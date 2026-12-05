import { ROUTINES_PER_BOT_MAX } from "@shared/bots/routines/contracts";
import { effectiveAutoPauseThreshold, isWithinQuietHours, quietHoursEndInstant } from "@shared/bots/guardrails";
import { buildRunBudget } from "@shared/conversations/budget";
import { missedOccurrences, nextRoutineOccurrence, RoutineScheduleError, validateRoutineSchedule } from "@shared/bots/routines/schedule";
import { askBotThread } from "@main/bots/conversations/runner";
import { buildRoutineCalendar } from "@shared/bots/routines/calendar";
import type { Routine, RoutineActivityStats, RoutineInput, RoutineRun, RoutineRunStatus } from "@shared/types/bots/routines.types";
import type { RoutineScheduler, RoutineSchedulerDeps } from "@main/types/bots/routines.types";
import { pollConnectorTrigger } from "./connectorPoll";
import { routineTarget } from "./dispatch";
import { routinePrompt } from "./prompt";

const RUN_TIMEOUT_MS = 12 * 60 * 60_000;
/** setTimeout cannot wait longer than ~24.8 days; long waits re-arm in steps instead. */
const MAX_TIMER_MS = 6 * 60 * 60_000;
const RECENT_RUNS = 30;
const MAX_CHAIN_DEPTH = 4;
const DAY_MS = 24 * 60 * 60_000;
const WEEK_MS = 7 * DAY_MS;
const STATUS_BY_REPLY = { completed: "succeeded", failed: "failed", interrupted: "interrupted", "timed-out": "failed" } as const;
const COUNTED_FOR_DAILY_CAP = new Set<RoutineRunStatus>(["queued", "running", "needs-attention", "succeeded", "failed", "interrupted"]);

function computeActivityStats(routines: readonly Routine[], runs: readonly RoutineRun[], nowMs: number): RoutineActivityStats {
  const dayAgo = nowMs - DAY_MS;
  const weekAgo = nowMs - WEEK_MS;
  let runsLast24h = 0;
  let runsLast7d = 0;
  let succeededLast7d = 0;
  let failedLast7d = 0;
  let skippedLast7d = 0;
  for (const run of runs) {
    const at = Date.parse(run.createdAt);
    if (!Number.isFinite(at) || at < weekAgo) continue;
    runsLast7d += 1;
    if (at >= dayAgo && COUNTED_FOR_DAILY_CAP.has(run.status)) runsLast24h += 1;
    if (run.status === "succeeded") succeededLast7d += 1;
    else if (run.status === "failed") failedLast7d += 1;
    else if (run.status === "cancelled") skippedLast7d += 1;
  }
  const autoPausedCount = routines.filter((routine) => !routine.active && !!routine.autoPausedReason).length;
  return { runsLast24h, runsLast7d, succeededLast7d, failedLast7d, skippedLast7d, autoPausedCount };
}

/**
 * Owns every bot's routines: scheduled runs, zero-LLM connector-poll triggers, routine chaining,
 * quiet-hours enforcement, daily run caps, and automatic failure auto-pause.
 */
export function createRoutineScheduler(deps: RoutineSchedulerDeps): RoutineScheduler {
  const clock = deps.clock ?? Date.now;
  const schedule = deps.schedule ?? ((callback, delayMs) => { const timer = setTimeout(callback, delayMs); timer.unref?.(); return () => clearTimeout(timer); });
  const active = new Map<string, AbortController>();
  const pending = new Set<Promise<void>>();
  let cancelTimer: (() => void) | null = null;
  let running = false;
  const nowIso = (): string => new Date(clock()).toISOString();

  const required = (id: string): Routine => {
    const routine = deps.store.get(id);
    if (!routine) throw new Error("This routine no longer exists.");
    return routine;
  };

  const nextRunAt = (routine: Pick<Routine, "active" | "schedule" | "timezone" | "trigger">): string | null => {
    if (!routine.active) return null;
    if (routine.trigger?.kind === "after-routine") return null;
    if (routine.trigger?.kind === "connector-poll") {
      return new Date(clock() + routine.trigger.pollMinutes * 60_000).toISOString();
    }
    return nextRoutineOccurrence(routine.schedule, routine.timezone, new Date(clock()))?.toISOString() ?? null;
  };

  const save = (routine: Routine): Routine => { deps.store.put(routine); deps.onChanged(routine.botId); return routine; };
  const saveRun = (run: RoutineRun): RoutineRun => { deps.store.putRun(run); deps.onChanged(run.botId); return run; };
  const updateRun = (id: string, patch: Partial<Pick<RoutineRun, "status" | "error" | "conversationId" | "triggerSummary">>): void => {
    const run = deps.store.getRun(id);
    if (run) saveRun({ ...run, ...patch, updatedAt: nowIso() });
  };
  const newRun = (routine: Routine, kind: RoutineRun["kind"], scheduledFor: string, status: RoutineRunStatus,
    extra: Partial<Pick<RoutineRun, "error" | "missed" | "triggerSummary">> = {}): RoutineRun => {
    const at = nowIso();
    return saveRun({
      id: deps.nextId(),
      routineId: routine.id,
      botId: routine.botId,
      kind,
      scheduledFor,
      routineName: routine.name,
      status,
      error: extra.error ?? null,
      ...(extra.triggerSummary ? { triggerSummary: extra.triggerSummary } : {}),
      missed: extra.missed ?? null,
      conversationId: null,
      createdAt: at,
      updatedAt: at
    });
  };

  const detectChainCycle = (routineId: string | null, sourceId: string): boolean => {
    const visited = new Set<string>(routineId ? [routineId] : []);
    let cursor: string | null = sourceId;
    while (cursor) {
      if (visited.has(cursor)) return true;
      visited.add(cursor);
      const node = deps.store.get(cursor);
      cursor = node?.trigger?.kind === "after-routine" ? node.trigger.sourceRoutineId : null;
    }
    return false;
  };

  /** Checks an editor or tool input against the bot, workspace, trigger and schedule rules before anything is stored. */
  const validate = (input: RoutineInput, editingId: string | null = null): void => {
    const workspace = deps.workspaces().find((entry) => entry.id === input.workspaceId);
    if (!workspace) throw new Error("Choose a workspace that is open in Nora.");
    const bot = deps.bot(input.workspaceId, input.botId);
    if (!bot) throw new Error(`This bot is not available in ${workspace.name}.`);
    validateRoutineSchedule(input.schedule, input.timezone);
    if (input.trigger?.kind === "after-routine") {
      const source = deps.store.get(input.trigger.sourceRoutineId);
      if (!source) throw new Error("Choose an existing source routine to chain after.");
      if (editingId && source.id === editingId) throw new Error("A routine cannot trigger itself.");
      if (detectChainCycle(editingId, source.id)) throw new Error("Chaining these routines would form a cycle.");
    } else if (input.trigger?.kind === "connector-poll") {
      const { connectorId } = input.trigger;
      if (!deps.connectorTools?.available({ workspaceId: input.workspaceId, botId: input.botId }).some((connector) => connector.id === connectorId)) {
        throw new Error("Choose a connector this bot can use in the routine's workspace.");
      }
    } else if ((!input.trigger || input.trigger.kind === "schedule") && input.active && input.schedule.kind === "once" && !nextRunAt(input)) {
      throw new RoutineScheduleError("Choose a date and time in the future.");
    }
  };

  const runsTodayForBot = (botId: string): number => {
    const dayAgo = clock() - DAY_MS;
    return deps.store.runs(botId, 200).filter((run) => {
      const at = Date.parse(run.createdAt);
      return Number.isFinite(at) && at >= dayAgo && COUNTED_FOR_DAILY_CAP.has(run.status);
    }).length;
  };

  const recordOutcomeAndChain = (routine: Routine, status: RoutineRunStatus, errorMessage: string | null, replyText: string | null, chainDepth: number): void => {
    const current = deps.store.get(routine.id);
    if (current) {
      if (status === "succeeded") {
        if ((current.consecutiveFailures ?? 0) > 0 || current.autoPausedReason) {
          save({ ...current, consecutiveFailures: 0, autoPausedReason: null, updatedAt: nowIso() });
        }
      } else if (status === "failed") {
        const bot = deps.bot(current.workspaceId, current.botId);
        const failures = (current.consecutiveFailures ?? 0) + 1;
        const threshold = effectiveAutoPauseThreshold(bot?.guardrails);
        if (threshold > 0 && failures >= threshold) {
          const reason = `Paused automatically after ${failures} consecutive failures${errorMessage ? `: ${errorMessage.slice(0, 300)}` : "."}`;
          save({ ...current, active: false, nextRunAt: null, consecutiveFailures: failures, autoPausedReason: reason, updatedAt: nowIso() });
          arm();
        } else {
          save({ ...current, consecutiveFailures: failures, updatedAt: nowIso() });
        }
      }
    }

    if (chainDepth >= MAX_CHAIN_DEPTH) return;
    if (status !== "succeeded" && status !== "failed" && status !== "interrupted") return;
    const downstream = deps.store.all().filter((candidate) =>
      candidate.active
      && candidate.trigger?.kind === "after-routine"
      && candidate.trigger.sourceRoutineId === routine.id
      && (candidate.trigger.onStatus === "any" || status === "succeeded")
    );
    for (const next of downstream) {
      if (deps.store.unfinishedRuns(next.id).length) continue;
      const summary = `Triggered after "${routine.name}" (${status})`;
      const context = [
        `Triggered because upstream routine "${routine.name}" finished with status "${status}".`,
        ...(replyText?.trim() ? [`Upstream report:\n${replyText.trim().slice(0, 4000)}`] : []),
        ...(errorMessage ? [`Upstream error: ${errorMessage}`] : [])
      ].join("\n\n");
      const guard = checkGuardrailsBeforeRun(next, new Date(clock()), false);
      if (guard === "skip") continue;
      dispatch(next, newRun(next, "event", nowIso(), "queued", { triggerSummary: summary }), context, chainDepth + 1);
    }
  };

  /** Returns `"run"`, `"defer"`, or `"skip"` based on the bot's quiet hours and daily run cap. */
  const checkGuardrailsBeforeRun = (routine: Routine, now: Date, allowDefer: boolean): "run" | "defer" | "skip" => {
    const bot = deps.bot(routine.workspaceId, routine.botId);
    const guardrails = bot?.guardrails;
    if (!guardrails) return "run";
    if (guardrails.quietHours && isWithinQuietHours(guardrails.quietHours, now)) {
      if (guardrails.quietHours.policy === "defer" && allowDefer) {
        const resumeAt = quietHoursEndInstant(guardrails.quietHours, now).toISOString();
        save({ ...routine, nextRunAt: resumeAt, updatedAt: nowIso() });
        return "defer";
      }
      newRun(routine, "scheduled", now.toISOString(), "cancelled", { error: "Skipped during quiet hours." });
      return "skip";
    }
    if (guardrails.maxRunsPerDay && runsTodayForBot(routine.botId) >= guardrails.maxRunsPerDay) {
      newRun(routine, "scheduled", now.toISOString(), "cancelled", { error: `Skipped: daily routine limit (${guardrails.maxRunsPerDay}/day) reached.` });
      return "skip";
    }
    return "run";
  };

  function createMany(inputs: readonly RoutineInput[]): Routine[] {
    const additions = new Map<string, number>();
    for (const input of inputs) {
      const count = (additions.get(input.botId) ?? 0) + 1;
      additions.set(input.botId, count);
      if (deps.store.count(input.botId) + count > ROUTINES_PER_BOT_MAX) throw new Error(`A bot can have at most ${ROUTINES_PER_BOT_MAX} routines.`);
      validate(input);
    }
    const at = nowIso();
    const routines = inputs.map((input): Routine => ({ ...input, id: deps.nextId(), nextRunAt: nextRunAt(input), threadId: null, createdAt: at, updatedAt: at }));
    deps.store.putMany(routines);
    for (const botId of additions.keys()) deps.onChanged(botId);
    arm();
    return routines;
  }

  async function execute(routine: Routine, run: RoutineRun, controller: AbortController, triggerContext: string | null, chainDepth: number): Promise<void> {
    const workspace = deps.workspaces().find((entry) => entry.id === routine.workspaceId);
    const bot = workspace ? deps.bot(workspace.id, routine.botId) : null;
    if (!workspace || !bot) {
      const error = workspace ? "The bot is no longer available in this routine's workspace." : "The routine's workspace is not open in Nora.";
      updateRun(run.id, { status: "failed", error });
      recordOutcomeAndChain(routine, "failed", error, null, chainDepth);
      return;
    }
    let effectiveTriggerContext = triggerContext;
    if (routine.trigger?.kind === "connector-poll" && !effectiveTriggerContext && run.kind === "manual") {
      if (!deps.connectorTools) {
        const error = "Connectors are unavailable for polling in this environment.";
        updateRun(run.id, { status: "failed", error });
        recordOutcomeAndChain(routine, "failed", error, null, chainDepth);
        return;
      }
      const polled = await pollConnectorTrigger({
        trigger: routine.trigger,
        connectors: deps.connectorTools,
        workspaceId: workspace.id,
        botId: bot.id,
        previous: deps.store.getPollState(routine.id) ?? null,
        manual: true,
        nowIso: nowIso()
      });
      deps.store.putPollState(routine.id, polled.nextState);
      if (polled.kind === "changed") {
        effectiveTriggerContext = polled.context;
        updateRun(run.id, { triggerSummary: polled.summary });
      }
    }
    const runner = { host: deps.host, nextId: deps.nextId };
    const { conversationId, workspaceId } = await routineTarget(runner, routine, bot, workspace);
    const current = deps.store.get(routine.id);
    if (current && routine.runIn === "thread" && current.threadId !== conversationId) save({ ...current, threadId: conversationId });
    updateRun(run.id, { status: "running", conversationId });
    const sharedPath = bot.scope.kind === "workspace" && bot.scope.storage === "shared" ? workspace.workspace.path : null;
    const heartbeatChecklist = routine.useHeartbeatFile && deps.botHome
      ? await deps.botHome.readFile(bot.id, "HEARTBEAT.md", sharedPath).catch(() => null)
      : null;
    const budget = buildRunBudget(bot.guardrails);
    const reply = await askBotThread(runner, {
      conversationId,
      instruction: routinePrompt(routine, run, heartbeatChecklist, effectiveTriggerContext),
      signal: controller.signal,
      ...(workspaceId ? { workspaceId } : {}),
      ...(budget ? { budget } : {}),
      timeoutMs: deps.runTimeoutMs ?? RUN_TIMEOUT_MS,
      onWaiting: () => updateRun(run.id, { status: "needs-attention" })
    });
    const status = STATUS_BY_REPLY[reply.status];
    const error = reply.status === "timed-out" ? "The run took too long and was stopped." : reply.failure?.slice(0, 500) ?? null;
    updateRun(run.id, { status, error });
    recordOutcomeAndChain(routine, status, error, reply.text, chainDepth);
  }

  function dispatch(routine: Routine, run: RoutineRun, triggerContext: string | null = null, chainDepth = 0): void {
    const controller = new AbortController();
    active.set(run.id, controller);
    const work = execute(routine, run, controller, triggerContext, chainDepth)
      .catch((error: unknown) => {
        const message = (error instanceof Error ? error.message : "The run could not start.").slice(0, 500);
        updateRun(run.id, { status: "failed", error: message });
        recordOutcomeAndChain(routine, "failed", message, null, chainDepth);
        deps.onError(error);
      })
      .finally(() => { active.delete(run.id); pending.delete(work); });
    pending.add(work);
  }

  function dispatchConnectorPoll(routine: Routine): void {
    if (routine.trigger?.kind !== "connector-poll") return;
    const trigger = routine.trigger;
    const work = (async () => {
      if (!deps.connectorTools) return;
      const polled = await pollConnectorTrigger({
        trigger,
        connectors: deps.connectorTools,
        workspaceId: routine.workspaceId,
        botId: routine.botId,
        previous: deps.store.getPollState(routine.id) ?? null,
        manual: false,
        nowIso: nowIso()
      });
      deps.store.putPollState(routine.id, polled.nextState);
      if (polled.kind !== "changed") return;
      if (deps.store.unfinishedRuns(routine.id).length) return;
      dispatch(routine, newRun(routine, "event", nowIso(), "queued", { triggerSummary: polled.summary }), polled.context, 0);
    })().catch((error: unknown) => {
      const message = (error instanceof Error ? error.message : "Connector poll failed.").slice(0, 500);
      newRun(routine, "event", nowIso(), "failed", { error: message });
      recordOutcomeAndChain(routine, "failed", message, null, 0);
      deps.onError(error);
    }).finally(() => { pending.delete(work); });
    pending.add(work);
  }

  function arm(): void {
    cancelTimer?.(); cancelTimer = null;
    if (!running) return;
    const due = deps.store.all().flatMap((routine) => routine.active && routine.nextRunAt ? [Date.parse(routine.nextRunAt)] : []);
    if (!due.length) return;
    const delay = Math.min(Math.max(0, Math.min(...due) - clock()), MAX_TIMER_MS);
    cancelTimer = schedule(() => { cancelTimer = null; try { processDue(); } catch (error) { deps.onError(error); arm(); } }, delay);
  }

  /** Occurrences from while Nora was closed are summarised on one cancelled run; `run-once` keeps the newest due so it runs now. */
  function settleMissed(): void {
    const now = new Date(clock());
    for (const routine of deps.store.all()) {
      if (!routine.active || !routine.nextRunAt || Date.parse(routine.nextRunAt) > now.getTime()) continue;
      if (routine.trigger?.kind === "after-routine") {
        save({ ...routine, nextRunAt: null, updatedAt: nowIso() });
        continue;
      }
      if (routine.trigger?.kind === "connector-poll") {
        save({ ...routine, nextRunAt: now.toISOString(), updatedAt: nowIso() });
        continue;
      }
      if (routine.schedule.kind === "once") {
        if (routine.missedPolicy === "skip") {
          newRun(routine, "scheduled", routine.nextRunAt, "cancelled", { missed: { count: 1, until: null }, error: "Nora was closed at this time." });
          save({ ...routine, active: false, nextRunAt: null, updatedAt: nowIso() });
        }
        continue;
      }
      const missed = missedOccurrences(routine.schedule, routine.timezone, new Date(routine.nextRunAt), now);
      const dropped = routine.missedPolicy === "run-once" ? missed.count - (missed.truncated ? 0 : 1) : missed.count;
      const until = routine.missedPolicy === "run-once" ? missed.previous : missed.last;
      if (dropped > 0 && until) {
        newRun(routine, "scheduled", routine.nextRunAt, "cancelled",
          { missed: { count: dropped, until: dropped > 1 ? until.toISOString() : null }, error: "Nora was closed at this time." });
      }
      save({ ...routine, nextRunAt: (routine.missedPolicy === "run-once" ? missed.last : missed.next).toISOString(), updatedAt: nowIso() });
    }
  }

  function processDue(): void {
    const now = new Date(clock());
    for (const routine of deps.store.all()) {
      if (!routine.active || !routine.nextRunAt || Date.parse(routine.nextRunAt) > now.getTime()) continue;
      if (routine.trigger?.kind === "after-routine") continue;
      if (routine.trigger?.kind === "connector-poll") {
        const guard = checkGuardrailsBeforeRun(routine, now, true);
        if (guard === "defer") continue;
        const advanced = save({ ...routine, nextRunAt: new Date(now.getTime() + routine.trigger.pollMinutes * 60_000).toISOString(), updatedAt: nowIso() });
        if (guard === "skip") continue;
        if (deps.store.unfinishedRuns(routine.id).length) continue;
        dispatchConnectorPoll(advanced);
        continue;
      }
      if (routine.schedule.kind === "once") {
        const guard = checkGuardrailsBeforeRun(routine, now, true);
        if (guard === "defer") continue;
        const finished = save({ ...routine, active: false, nextRunAt: null, updatedAt: nowIso() });
        if (guard === "skip") continue;
        dispatch(finished, newRun(routine, "scheduled", routine.nextRunAt, "queued"));
        continue;
      }
      // Late wake-ups (sleep, a busy machine) collapse to the newest due occurrence instead of a burst of runs.
      const guard = checkGuardrailsBeforeRun(routine, now, true);
      if (guard === "defer") continue;
      const missed = missedOccurrences(routine.schedule, routine.timezone, new Date(routine.nextRunAt), now);
      const advanced = save({ ...routine, nextRunAt: missed.next.toISOString(), updatedAt: nowIso() });
      if (guard === "skip") continue;
      if (deps.store.unfinishedRuns(routine.id).length) {
        newRun(advanced, "scheduled", missed.last.toISOString(), "cancelled", { error: "Skipped because the previous run had not finished." });
        continue;
      }
      dispatch(advanced, newRun(advanced, "scheduled", missed.last.toISOString(), "queued"));
    }
    arm();
  }

  return {
    start() {
      running = true;
      for (const run of deps.store.allUnfinishedRuns()) updateRun(run.id, { status: "interrupted", error: "Nora closed before this run finished." });
      try { settleMissed(); } catch (error) { deps.onError(error); }
      arm();
      // Routines kept due by `run-once` start right away.
      schedule(() => { if (running) processDue(); }, 0);
    },
    stop() { running = false; cancelTimer?.(); cancelTimer = null; },
    list: (botId) => {
      const routines = deps.store.list(botId);
      const allRecent = deps.store.runs(botId, 200);
      return {
        routines,
        runs: allRecent.slice(0, RECENT_RUNS),
        stats: computeActivityStats(routines, allRecent, clock())
      };
    },
    calendar(range) {
      const routines = deps.store.all().map((routine) => {
        const bot = deps.bot(routine.workspaceId, routine.botId);
        return { routine, bot: bot ? { name: bot.name, avatar: bot.avatar } : null };
      });
      return buildRoutineCalendar(range, routines, deps.store.allRuns());
    },
    create(input) { return createMany([input])[0]; },
    createMany,
    update(id, input) {
      const current = required(id);
      if (current.botId !== input.botId) throw new Error("A routine cannot move to another bot.");
      validate(input, id);
      // A new place or workspace starts a fresh routine thread.
      const threadId = current.runIn === input.runIn && current.workspaceId === input.workspaceId ? current.threadId : null;
      const resetFailures = input.active ? { consecutiveFailures: 0, autoPausedReason: null } : {};
      const routine = save({ ...current, ...input, ...resetFailures, threadId, nextRunAt: nextRunAt(input), updatedAt: nowIso() });
      arm();
      return routine;
    },
    setActive(id, value) {
      const current = required(id);
      if (value && (!current.trigger || current.trigger.kind === "schedule") && current.schedule.kind === "once" && !nextRunAt({ ...current, active: true })) {
        throw new RoutineScheduleError("Choose a date and time in the future first.");
      }
      const routine = save({
        ...current,
        active: value,
        ...(value ? { consecutiveFailures: 0, autoPausedReason: null } : {}),
        nextRunAt: nextRunAt({ ...current, active: value }),
        updatedAt: nowIso()
      });
      arm();
      return routine;
    },
    remove(id) {
      const current = required(id);
      for (const run of deps.store.unfinishedRuns(id)) active.get(run.id)?.abort();
      deps.store.remove(id);
      deps.onChanged(current.botId);
      arm();
    },
    runNow(id) {
      const routine = required(id);
      if (deps.store.unfinishedRuns(id).length) throw new Error("This routine is already running.");
      const run = newRun(routine, "manual", nowIso(), "queued");
      dispatch(routine, run);
      return run;
    },
    processDue,
    async idle() { while (pending.size) await Promise.all([...pending]); }
  };
}
