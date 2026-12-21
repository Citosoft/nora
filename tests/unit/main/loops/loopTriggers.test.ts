import assert from "node:assert/strict";
import test from "node:test";
import { createLoopTriggerService } from "@main/loops/loopTriggers";
import type { LoopDefinition, LoopRun } from "@shared/appTypes";
import type { LoopTrigger, LoopTriggerStatus } from "@shared/types/loopTrigger.types";
import type { LoopLaunchPort, LoopRunPlacement } from "@main/types/loopLaunch.types";
import type { LoopTriggerState } from "@main/types/loopTriggers.types";
import type { ConnectorToolAccess } from "@main/types/connectors/connectors.types";
import { definition } from "./fixture";

const HOUR = 3_600_000;
const START = Date.parse("2026-12-14T08:00:00.000Z");
const daily = (time: string, missedPolicy: "skip" | "run-once" = "skip"): LoopTrigger =>
  ({ kind: "schedule", schedule: { kind: "daily", time }, timezone: "UTC", missedPolicy });

function workflow(id: string, trigger: LoopTrigger, triggerEnabled = true, name = id): LoopDefinition {
  return { ...definition(), id, name, projectId: "project", trigger, triggerEnabled };
}

function runOf(source: LoopDefinition, status: LoopRun["status"], id = `run-${source.id}`): LoopRun {
  return {
    id, projectId: source.projectId, definitionId: source.id, definition: source, objective: "Ship", specPath: null, taskPath: null, handoffPath: null,
    limits: source.limits, status, stopReason: null, sessionId: null, worktreeId: null, worktreePath: null, outputLog: "", outputEvents: [], roles: [],
    iterations: [{ number: 1, startedAt: "2026-12-14T08:00:00.000Z", completedAt: null, results: [{ roleId: "r", outcome: "complete", summary: "All done", completedAt: "2026-12-14T08:01:00.000Z" }] }],
    events: [], activeRoleId: null, activeToken: null, createdAt: "2026-12-14T08:00:00.000Z", startedAt: "2026-12-14T08:00:00.000Z", updatedAt: "2026-12-14T08:00:00.000Z", completedAt: null
  };
}

function world(initial: LoopDefinition[], options: { saved?: LoopTriggerState; connectors?: ConnectorToolAccess | null; placement?: LoopRunPlacement } = {}) {
  const state = { now: START, definitions: initial, runs: [] as LoopRun[], started: [] as { definitionId: string; objective: string }[], errors: [] as unknown[], statuses: [] as LoopTriggerStatus[],
    saved: options.saved ?? { version: 1 as const, entries: [] }, placement: options.placement ?? "project-folder", timers: [] as { delay: number; fire: () => void; cancelled: boolean }[] };
  const launch: LoopLaunchPort = {
    runPlacement: () => state.placement,
    runner: { startRun: async (payload) => {
      state.started.push({ definitionId: payload.definitionId, objective: payload.objective });
      const source = state.definitions.find((entry) => entry.id === payload.definitionId);
      assert.ok(source);
      const run = { ...runOf(source, "running", `started-${state.started.length}`), startedAt: "2026-12-14T08:00:00.000Z" };
      state.runs.push(run);
      return run;
    } }
  };
  const service = createLoopTriggerService({
    store: { load: async () => state.saved, save: async (value) => { state.saved = value; } },
    projects: () => [{ id: "project", name: "Sales" }],
    listDefinitions: async () => state.definitions,
    listRuns: async () => state.runs,
    launch,
    connectors: options.connectors ?? null,
    clock: () => state.now,
    schedule: (callback, delay) => { const timer = { delay, fire: callback, cancelled: false }; state.timers.push(timer); return () => { timer.cancelled = true; }; },
    onError: (error) => state.errors.push(error),
    onStatusChanged: (status) => state.statuses.push(status)
  });
  /** Moves the clock and fires the pending timer like the real one would, then waits for the queued work. */
  async function advance(ms: number): Promise<void> {
    state.now += ms;
    const live = state.timers.filter((timer) => !timer.cancelled);
    live.at(-1)?.fire();
    await service.refresh();
  }
  return { state, service, advance };
}

const settle = (): Promise<void> => new Promise<void>((resolve) => setTimeout(resolve, 0));

test("a scheduled workflow starts at its time and then waits for the next occurrence", async () => {
  const w = world([workflow("daily", daily("09:00"))]);
  await w.service.start();
  assert.equal(w.state.started.length, 0);
  assert.equal(w.state.timers.at(-1)?.delay, HOUR);
  await w.advance(HOUR);
  await settle();
  assert.equal(w.state.started.length, 1);
  assert.match(w.state.started[0]?.objective ?? "", /started automatically on its schedule/);
  assert.equal(w.service.lastOutcome("project", "daily")?.outcome, "started");
  assert.equal(w.state.saved.entries[0]?.nextRunAt, "2026-12-15T09:00:00.000Z");
});

test("an automatic start leads with the workflow's default goal, then says what started it", async () => {
  const w = world([{ ...workflow("daily", daily("09:00")), defaultGoal: "Write the weekly report" }]);
  await w.service.start();
  await w.advance(HOUR);
  await settle();
  assert.match(w.state.started[0]?.objective ?? "", /^Write the weekly report\n\n.*started automatically on its schedule/);
});

test("manual and switched-off workflows never start by themselves", async () => {
  const w = world([workflow("manual", { kind: "manual" }), workflow("off", daily("09:00"), false)]);
  await w.service.start();
  assert.equal(w.state.timers.filter((timer) => !timer.cancelled).length, 0);
  assert.deepEqual(w.state.saved.entries, []);
});

test("a previous run that is still going skips the occurrence and says so", async () => {
  const flow = workflow("daily", daily("09:00"));
  const w = world([flow]);
  w.state.runs.push(runOf(flow, "running", "earlier"));
  await w.service.start();
  await w.advance(HOUR);
  await settle();
  assert.equal(w.state.started.length, 0);
  assert.deepEqual(w.service.lastOutcome("project", "daily")?.outcome, "skipped");
});

test("a paused run does not block the next automatic start, but an in-progress one does", async () => {
  const flow = workflow("daily", daily("09:00"));
  const paused = world([flow]);
  paused.state.runs.push(runOf(flow, "paused", "stuck"));
  await paused.service.start();
  await paused.advance(HOUR);
  await settle();
  assert.equal(paused.state.started.length, 1);
  for (const status of ["preparing", "running", "pausing"] as const) {
    const busy = world([flow]);
    busy.state.runs.push(runOf(flow, status, "busy"));
    await busy.service.start();
    await busy.advance(HOUR);
    await settle();
    assert.equal(busy.state.started.length, 0, status);
  }
});

test("status changes are published once each and listed per workspace", async () => {
  const w = world([workflow("daily", daily("09:00"))]);
  await w.service.start();
  const afterStart = w.state.statuses.length;
  assert.equal(afterStart, 1);
  assert.deepEqual(w.service.statuses("project").map((status) => status.nextRunAt), ["2026-12-14T09:00:00.000Z"]);
  assert.deepEqual(w.service.statuses("elsewhere"), []);
  await w.service.refresh();
  assert.equal(w.state.statuses.length, afterStart, "an unchanged status is not republished");
  await w.advance(HOUR);
  await settle();
  const latest = w.state.statuses.at(-1);
  assert.equal(latest?.lastFired?.outcome, "started");
  assert.equal(latest?.nextRunAt, "2026-12-15T09:00:00.000Z");
});

test("removing a workflow disarms it and recreating it publishes the same schedule again", async () => {
  const definition = workflow("daily", daily("09:00"));
  const w = world([definition]);
  await w.service.start();
  w.state.definitions = [];
  await w.service.refresh();
  assert.deepEqual(w.service.statuses("project"), []);
  assert.ok(w.state.timers.every((timer) => timer.cancelled));
  w.state.definitions = [definition];
  await w.service.refresh();
  assert.equal(w.state.statuses.length, 2);
  assert.deepEqual(w.state.statuses[1], w.state.statuses[0]);
});

test("an unavailable workspace records a failure instead of throwing", async () => {
  const w = world([workflow("daily", daily("09:00"))], { placement: "unavailable" });
  await w.service.start();
  await w.advance(HOUR);
  await settle();
  const outcome = w.service.lastOutcome("project", "daily");
  assert.equal(outcome?.outcome, "failed");
  assert.match(outcome?.message ?? "", /Workspace Sales is unavailable/);
  assert.deepEqual(w.state.errors, []);
});

test("occurrences missed while Nora was closed are summarised, and run-once starts the newest", async () => {
  const saved = (id: string): LoopTriggerState => ({ version: 1, entries: [{ projectId: "project", definitionId: id,
    triggerKey: JSON.stringify(id === "skip" ? daily("09:00") : daily("09:00", "run-once")), nextRunAt: "2026-12-12T09:00:00.000Z", poll: null, lastFired: null }] });
  const skipping = world([workflow("skip", daily("09:00"))], { saved: saved("skip") });
  await skipping.service.start();
  assert.equal(skipping.service.lastOutcome("project", "skip")?.outcome, "skipped");
  // 08:00 on the 14th: the 12th and 13th were missed and today's 09:00 is still ahead.
  assert.equal(skipping.state.saved.entries[0]?.nextRunAt, "2026-12-14T09:00:00.000Z");

  const catchingUp = world([workflow("catch", daily("09:00", "run-once"))], { saved: saved("catch") });
  await catchingUp.service.start();
  assert.equal(catchingUp.state.saved.entries[0]?.nextRunAt, "2026-12-13T09:00:00.000Z");
});

test("editing a trigger resets its schedule and a definition changed before firing does not fire", async () => {
  const w = world([workflow("daily", daily("09:00"))]);
  await w.service.start();
  w.state.definitions = [workflow("daily", daily("09:00"), false)];
  await w.advance(HOUR);
  await settle();
  assert.equal(w.state.started.length, 0);
  w.state.definitions = [workflow("daily", daily("18:00"))];
  await w.service.refresh();
  assert.equal(w.state.saved.entries[0]?.nextRunAt, "2026-12-14T18:00:00.000Z");
});

test("a workflow that follows another starts once when the source finishes in this session", async () => {
  const source = workflow("source", { kind: "manual" });
  const follower = workflow("follower", { kind: "workflow-finished", workflowId: "source", outcome: "completed" });
  const w = world([source, follower]);
  await w.service.start();
  w.service.observeRun(runOf(source, "running"));
  w.service.observeRun(runOf(source, "completed"));
  w.service.observeRun(runOf(source, "completed"));
  await settle(); await settle();
  assert.equal(w.state.started.length, 1);
  assert.match(w.state.started[0]?.objective ?? "", /after "source" completed[\s\S]*All done/);
});

test("followers ignore runs they did not see in progress and honour the completed/any choice", async () => {
  const source = workflow("source", { kind: "manual" });
  const onComplete = workflow("complete-only", { kind: "workflow-finished", workflowId: "source", outcome: "completed" });
  const onAny = workflow("any", { kind: "workflow-finished", workflowId: "source", outcome: "any" });
  const w = world([source, onComplete, onAny]);
  await w.service.start();
  w.service.observeRun(runOf(source, "completed", "old"));
  await settle(); await settle();
  assert.equal(w.state.started.length, 0);
  w.service.observeRun(runOf(source, "running", "fresh"));
  w.service.observeRun(runOf(source, "cancelled", "fresh"));
  await settle(); await settle();
  assert.deepEqual(w.state.started.map((entry) => entry.definitionId), ["any"]);
});

test("workflows that follow each other stop after four links", async () => {
  const a = workflow("a", { kind: "workflow-finished", workflowId: "b", outcome: "any" });
  const b = workflow("b", { kind: "workflow-finished", workflowId: "a", outcome: "any" });
  const w = world([a, b]);
  await w.service.start();
  const finish = async (run: LoopRun): Promise<void> => {
    w.state.runs.length = 0;
    w.service.observeRun({ ...run, status: "running" });
    w.service.observeRun({ ...run, status: "completed" });
    await settle(); await settle();
  };
  await finish(runOf(b, "completed", "seed"));
  for (let step = 0; step < 6; step += 1) {
    const latest = w.state.runs.at(-1);
    if (!latest) break;
    await finish(latest);
  }
  assert.equal(w.state.started.length, 4);
  const stopped = ["a", "b"].map((id) => w.service.lastOutcome("project", id)).find((outcome) => outcome?.outcome === "skipped");
  assert.match(stopped?.message ?? "", /four deep/);
});

test("connector polling takes a baseline first and starts the workflow only for new items", async () => {
  let items = [{ id: "1" }];
  const connectors: ConnectorToolAccess = {
    call: async () => ({ isError: false, content: [{ type: "text", text: JSON.stringify(items) }] }),
    available: () => []
  };
  const poller = workflow("poller", { kind: "connector-poll", connectorId: "6f9619ff-8b86-d011-b42d-00c04fc964ff", tool: "list", args: {}, pollMinutes: 5 });
  const w = world([poller], { connectors });
  await w.service.start();
  await w.advance(1000);
  await settle();
  assert.equal(w.state.started.length, 0);
  items = [{ id: "1" }, { id: "2" }];
  await w.advance(5 * 60_000);
  await settle();
  assert.equal(w.state.started.length, 1);
  assert.match(w.state.started[0]?.objective ?? "", /something changed in a connected app/);
});
