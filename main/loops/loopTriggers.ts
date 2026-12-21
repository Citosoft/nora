import { nextRoutineOccurrence } from "@shared/bots/routines/schedule";
import type { LoopDefinition, LoopRun } from "@shared/appTypes";
import { pollConnectorTrigger } from "@main/scheduling/connectorPoll";
import { createDueTimer } from "@main/scheduling/dueTimer";
import { isDue } from "@main/scheduling/item";
import { settleMissedOccurrences } from "@main/scheduling/missed";
import type { LoopTriggerOutcome, LoopTriggerStatus } from "@shared/types/loopTrigger.types";
import type { LoopTriggerEntry, LoopTriggerService, LoopTriggerServiceDeps } from "@main/types/loopTriggers.types";
import { launchWorkflowRun } from "./launchRun";
import { automaticRunObjective, connectorChangeObjective, followUpObjective, scheduledObjective } from "./triggerObjective";

/** A chain of workflows that each start the next stops here, so a loop between workflows cannot run away. */
const MAX_CHAIN_DEPTH = 4;
const keyOf = (projectId: string, definitionId: string): string => `${projectId}\n${definitionId}`;
const isFinished = (run: Pick<LoopRun, "status">): boolean => run.status === "completed" || run.status === "cancelled";
/**
 * Only a run that is actually working holds back the next automatic start (a run waiting on an approval stays `running`).
 * A paused run is waiting for a person, often after a failed start or a restart, and must not block the workflow forever.
 */
const isRunInProgress = (run: Pick<LoopRun, "status">): boolean => run.status === "preparing" || run.status === "running" || run.status === "pausing";
const triggerKeyOf = (definition: LoopDefinition): string => JSON.stringify(definition.trigger);

/**
 * Starts workflows by themselves when their trigger fires: on a schedule, when a connector poll finds something new, or
 * after another workflow finishes. Schedules and polling share the scheduling core with routines (`main/scheduling/`).
 * Only enabled automatic triggers run, and the definition is re-read at fire time so a deleted or edited workflow never
 * fires from stale state.
 */
export function createLoopTriggerService(deps: LoopTriggerServiceDeps): LoopTriggerService {
  let entries = new Map<string, LoopTriggerEntry>();
  /** Every workflow seen at the last refresh, with its workspace name for error messages. */
  let definitions = new Map<string, { definition: LoopDefinition; projectName: string }>();
  const runStatus = new Map<string, LoopRun["status"]>();
  const chainDepth = new Map<string, number>();
  let serial: Promise<void> = Promise.resolve();
  let disposed = false;

  const nowIso = (): string => new Date(deps.clock()).toISOString();
  /** Last status sent per workflow, so listeners only hear about real changes. */
  const published = new Map<string, string>();
  const statusOf = (entry: LoopTriggerEntry): LoopTriggerStatus =>
    ({ projectId: entry.projectId, definitionId: entry.definitionId, nextRunAt: entry.nextRunAt, lastFired: entry.lastFired });
  const publishChanges = (): void => {
    for (const [key, entry] of entries) {
      const status = statusOf(entry);
      const serialised = JSON.stringify(status);
      if (published.get(key) === serialised) continue;
      published.set(key, serialised);
      try { deps.onStatusChanged(status); } catch (error) { deps.onError(error); }
    }
  };
  const persist = (): void => {
    publishChanges();
    void deps.store.save({ version: 1, entries: [...entries.values()] }).catch(deps.onError);
  };
  /** One operation at a time, so refreshes, due work and run observations never interleave across awaits. */
  const enqueue = (work: () => Promise<void>): Promise<void> => {
    const job = serial.then(() => (disposed ? undefined : work()));
    serial = job.catch(deps.onError);
    return job;
  };

  const record = (entry: LoopTriggerEntry, outcome: LoopTriggerOutcome["outcome"], message: string): void => {
    entry.lastFired = { at: nowIso(), outcome, message: message.slice(0, 500) };
  };

  const timer = createDueTimer({
    clock: deps.clock,
    schedule: deps.schedule,
    dueTimes: () => [...entries.values()].flatMap((entry) => entry.nextRunAt ? [Date.parse(entry.nextRunAt)] : []),
    onDue: () => { void enqueue(processDue); },
    onError: deps.onError
  });

  const initialNextRunAt = (definition: LoopDefinition): string | null => {
    const trigger = definition.trigger;
    if (trigger.kind === "schedule") return nextRoutineOccurrence(trigger.schedule, trigger.timezone, new Date(deps.clock()))?.toISOString() ?? null;
    // The first poll runs right away to take the baseline, so only changes after enabling start the workflow.
    if (trigger.kind === "connector-poll") return nowIso();
    return null;
  };

  async function reload(): Promise<void> {
    const next = new Map<string, { definition: LoopDefinition; projectName: string }>();
    for (const project of deps.projects()) {
      for (const definition of await deps.listDefinitions(project.id)) next.set(keyOf(project.id, definition.id), { definition, projectName: project.name });
    }
    definitions = next;
    const kept = new Map<string, LoopTriggerEntry>();
    for (const [key, { definition }] of next) {
      if (!definition.triggerEnabled || definition.trigger.kind === "manual") continue;
      const triggerKey = triggerKeyOf(definition);
      const existing = entries.get(key);
      kept.set(key, existing && existing.triggerKey === triggerKey ? existing : {
        projectId: definition.projectId, definitionId: definition.id, triggerKey, nextRunAt: initialNextRunAt(definition), poll: null, lastFired: null
      });
    }
    entries = kept;
    for (const key of published.keys()) {
      if (!entries.has(key)) published.delete(key);
    }
    persist();
    timer.arm();
  }

  /** Occurrences from while Nora was closed are recorded once, never replayed; `run-once` leaves the newest due. */
  function settleMissed(): void {
    const now = new Date(deps.clock());
    for (const [key, entry] of entries) {
      const trigger = definitions.get(key)?.definition.trigger;
      if (trigger?.kind !== "schedule" || !entry.nextRunAt || !isDue({ active: true, nextRunAt: entry.nextRunAt }, now.getTime())) continue;
      const settlement = settleMissedOccurrences({ schedule: trigger.schedule, timezone: trigger.timezone, missedPolicy: trigger.missedPolicy, nextRunAt: entry.nextRunAt, now });
      if (settlement.kind === "keep") continue;
      if (settlement.record) record(entry, "skipped", `Nora was closed at this time${settlement.record.count > 1 ? ` (${settlement.record.count} runs missed)` : ""}.`);
      entry.nextRunAt = settlement.nextRunAt;
    }
  }

  /** Starts the workflow unless its previous run is still going or its workspace is unavailable; every outcome is recorded. */
  async function fire(key: string, objective: (definition: LoopDefinition) => string, depth: number, triggerInput: import("@shared/types/loop.types").WorkflowInput): Promise<LoopRun | null> {
    const entry = entries.get(key);
    const known = definitions.get(key);
    if (!entry || !known) return null;
    const { projectName } = known;
    try {
      // Saves and deletions reach this service as a refresh, which may still be queued; never fire from a stale definition.
      const definition = (await deps.listDefinitions(known.definition.projectId)).find((entry) => entry.id === known.definition.id);
      if (!definition || !definition.triggerEnabled || triggerKeyOf(definition) !== entry.triggerKey) {
        void enqueue(reload);
        return null;
      }
      const runs = await deps.listRuns(definition.projectId);
      if (runs.some((run) => run.definitionId === definition.id && isRunInProgress(run))) {
        record(entry, "skipped", "The previous run is still going.");
        return null;
      }
      const run = await launchWorkflowRun(deps.launch, {
        projectId: definition.projectId, projectName, triggerInput, definitionId: definition.id, objective: automaticRunObjective(definition, objective(definition)), taskPath: null, branchSeed: definition.name
      });
      chainDepth.set(run.id, depth);
      record(entry, "started", "Started automatically.");
      return run;
    } catch (error) {
      record(entry, "failed", error instanceof Error ? error.message : "The workflow could not start.");
      return null;
    }
  }

  async function poll(key: string, entry: LoopTriggerEntry): Promise<void> {
    const trigger = definitions.get(key)?.definition.trigger;
    if (trigger?.kind !== "connector-poll") return;
    if (!deps.connectors) { record(entry, "failed", "Connectors are unavailable for polling in this environment."); return; }
    try {
      const polled = await pollConnectorTrigger({
        trigger, connectors: deps.connectors,
        // A workflow polls without a bot, so only connectors open to the whole workspace apply.
        subject: { workspaceId: entry.projectId, botId: null },
        caller: { kind: "workflow", workflowId: entry.definitionId },
        previous: entry.poll, manual: false, nowIso: nowIso()
      });
      entry.poll = polled.nextState;
      if (polled.kind === "changed") await fire(key, (definition) => connectorChangeObjective(definition.name, polled.context), 0, { kind: trigger.kind, connectorId: trigger.connectorId, tool: trigger.tool, count: polled.count, items: polled.items });
    } catch (error) {
      record(entry, "failed", error instanceof Error ? error.message : "The connector poll failed.");
      deps.onError(error);
    }
  }

  async function processDue(): Promise<void> {
    const nowMs = deps.clock();
    for (const [key, entry] of [...entries]) {
      const definition = definitions.get(key)?.definition;
      if (!definition || !entry.nextRunAt || !isDue({ active: true, nextRunAt: entry.nextRunAt }, nowMs)) continue;
      const trigger = definition.trigger;
      if (trigger.kind === "schedule") {
        const scheduledAt = entry.nextRunAt;
        // Advance first so a failure to start can never fire the same occurrence twice.
        entry.nextRunAt = nextRoutineOccurrence(trigger.schedule, trigger.timezone, new Date(nowMs))?.toISOString() ?? null;
        await fire(key, (current) => scheduledObjective(current.name, new Date(scheduledAt)), 0, { kind: trigger.kind, scheduledAt });
      } else if (trigger.kind === "connector-poll") {
        entry.nextRunAt = new Date(nowMs + trigger.pollMinutes * 60_000).toISOString();
        await poll(key, entry);
      }
    }
    persist();
    timer.arm();
  }

  async function startFollowers(source: LoopRun): Promise<void> {
    const depth = (chainDepth.get(source.id) ?? 0) + 1;
    for (const [key, { definition }] of definitions) {
      const trigger = definition.trigger;
      if (trigger.kind !== "workflow-finished" || definition.projectId !== source.projectId || trigger.workflowId !== source.definitionId) continue;
      if (!entries.has(key) || (trigger.outcome === "completed" && source.status !== "completed")) continue;
      if (depth > MAX_CHAIN_DEPTH) {
        const entry = entries.get(key);
        if (entry) record(entry, "skipped", "Stopped: workflows following each other went more than four deep.");
        continue;
      }
      await fire(key, (current) => followUpObjective(current.name, source), depth, { kind: trigger.kind, runId: source.id, workflowId: source.definitionId, status: source.status, objective: source.objective, output: source.iterations.at(-1)?.results.at(-1)?.output ?? source.iterations.at(-1)?.results.at(-1)?.summary ?? null });
    }
    persist();
  }

  return {
    start: () => enqueue(async () => {
      const saved = await deps.store.load();
      entries = new Map(saved.entries.map((entry) => [keyOf(entry.projectId, entry.definitionId), entry]));
      await reload();
      settleMissed();
      persist();
      timer.arm();
    }),
    refresh: () => enqueue(reload),
    observeRun(run) {
      const previous = runStatus.get(run.id);
      if (isFinished(run)) runStatus.delete(run.id); else runStatus.set(run.id, run.status);
      // Only runs seen in progress this session count, and only once, so old runs re-emitting a change never start followers.
      if (!isFinished(run) || previous === undefined || isFinished({ status: previous })) return;
      void enqueue(() => startFollowers(run));
    },
    lastOutcome: (projectId, definitionId) => entries.get(keyOf(projectId, definitionId))?.lastFired ?? null,
    statuses: (projectId) => [...entries.values()].filter((entry) => entry.projectId === projectId).map(statusOf),
    dispose() { disposed = true; timer.cancel(); }
  };
}
