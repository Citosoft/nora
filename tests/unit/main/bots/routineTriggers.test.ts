import assert from "node:assert/strict";
import test from "node:test";
import type { BotGuardrails } from "@shared/types/bots/guardrails.types";
import type { RoutineInput } from "@shared/types/bots/routines.types";
import type { ConnectorToolAccess } from "@main/types/connectors/connectors.types";
import type { Connector } from "@shared/types/connectors/connectors.types";
import { bot } from "../../shared/bots/fixtures";
import { daily, setup } from "./routineHarness";

const CONNECTOR = "00000000-0000-4000-8000-000000000001";
const withGuardrails = (guardrails: BotGuardrails) => bot("ada", { kind: "global" }, { guardrails });
const submits = (env: ReturnType<typeof setup>): string[] =>
  env.fake.commands.flatMap((command) => command.kind === "submit" ? [command.instruction] : []);

/** A connector whose tool returns whatever `items` holds at call time, counting calls. */
function fakeConnector(items: { current: unknown[] }) {
  const calls: string[] = [];
  const tools: ConnectorToolAccess = {
    async call(connectorId, tool) {
      calls.push(`${connectorId}:${tool}`);
      return { content: [{ type: "text", text: JSON.stringify({ issues: items.current }) }] };
    },
    available: () => [{ id: CONNECTOR } as Connector]
  };
  return { tools, calls };
}

const poll = (overrides: Partial<RoutineInput> = {}): RoutineInput => daily({ name: "Issue watch",
  trigger: { kind: "connector-poll", connectorId: CONNECTOR, tool: "list_issues", args: {}, select: "issues", pollMinutes: 15 }, ...overrides });

test("connector polls set a silent baseline, then wake the bot only for new or changed items", async () => {
  const items = { current: [{ id: 1, title: "Crash on launch" }] };
  const connector = fakeConnector(items);
  const env = setup("2026-11-15T08:00:00.000Z", { connectorTools: connector.tools });
  env.scheduler.start();
  const routine = env.scheduler.create(poll());
  assert.equal(routine.nextRunAt, "2026-11-15T08:15:00.000Z");

  env.advance("2026-11-15T08:15:00.000Z");
  env.scheduler.processDue();
  await env.scheduler.idle();
  assert.equal(connector.calls.length, 1);
  assert.deepEqual(env.scheduler.list("ada").runs, [], "the first poll only records a baseline");
  assert.equal(env.store.get(routine.id)?.nextRunAt, "2026-11-15T08:30:00.000Z");

  env.advance("2026-11-15T08:30:00.000Z");
  env.scheduler.processDue();
  await env.scheduler.idle();
  assert.deepEqual(env.scheduler.list("ada").runs, [], "unchanged items do not wake the bot");

  items.current = [{ id: 1, title: "Crash on launch" }, { id: 2, title: "Typo in settings" }];
  env.advance("2026-11-15T08:45:00.000Z");
  env.scheduler.processDue();
  await env.scheduler.idle();
  const [run] = env.scheduler.list("ada").runs;
  assert.equal(run.kind, "event");
  assert.equal(run.status, "succeeded");
  assert.equal(run.triggerSummary, "1 new/changed item from list_issues");
  const instruction = submits(env).at(-1) ?? "";
  assert.match(instruction, /event-triggered routine "Issue watch"/);
  assert.match(instruction, /Typo in settings/);
  assert.doesNotMatch(instruction, /Crash on launch/, "only the changed item is reported");
  assert.deepEqual(env.errors, []);
});

test("a connector-poll routine needs a connector the bot can use", () => {
  const env = setup("2026-11-15T08:00:00.000Z", { connectorTools: { async call() { throw new Error("unused"); }, available: () => [] } });
  assert.throws(() => env.scheduler.create(poll()), /connector this bot can use/);
  assert.throws(() => setup("2026-11-15T08:00:00.000Z").scheduler.create(poll()), /connector this bot can use/, "no connector access at all");
});

test("a failing connector poll records a failed event run", async () => {
  const env = setup("2026-11-15T08:00:00.000Z", { connectorTools: {
    async call() { return { isError: true, content: [{ type: "text", text: "Token expired" }] }; }, available: () => [{ id: CONNECTOR } as Connector] } });
  env.scheduler.start();
  env.scheduler.create(poll());
  env.advance("2026-11-15T08:15:00.000Z");
  env.scheduler.processDue();
  await env.scheduler.idle();
  const [run] = env.scheduler.list("ada").runs;
  assert.deepEqual([run.kind, run.status, run.error], ["event", "failed", "Token expired"]);
});

test("chained routines run after their source finishes, honouring onStatus", async () => {
  const env = setup("2026-11-15T08:00:00.000Z", { reply: (instruction) => instruction.includes("Fail please") ? new Error("Boom") : "Report body." });
  env.scheduler.start();
  const source = env.scheduler.create(daily({ name: "Morning brief" }));
  const onSuccess = env.scheduler.create(daily({ name: "Follow up", trigger: { kind: "after-routine", sourceRoutineId: source.id, onStatus: "succeeded" } }));
  assert.equal(onSuccess.nextRunAt, null, "chained routines have no clock of their own");

  env.scheduler.runNow(source.id);
  await env.scheduler.idle();
  await env.scheduler.idle();
  const followUp = env.scheduler.list("ada").runs.find((run) => run.routineId === onSuccess.id);
  assert.equal(followUp?.kind, "event");
  assert.equal(followUp?.triggerSummary, "Triggered after \"Morning brief\" (succeeded)");
  assert.match(submits(env).at(-1) ?? "", /Upstream report:\nReport body\./);

  const failing = env.scheduler.create(daily({ name: "Flaky", instruction: "Fail please" }));
  const onSuccessOnly = env.scheduler.create(daily({ name: "Only on success", trigger: { kind: "after-routine", sourceRoutineId: failing.id, onStatus: "succeeded" } }));
  const always = env.scheduler.create(daily({ name: "Always", trigger: { kind: "after-routine", sourceRoutineId: failing.id, onStatus: "any" } }));
  env.scheduler.runNow(failing.id);
  await env.scheduler.idle();
  await env.scheduler.idle();
  const runs = env.scheduler.list("ada").runs;
  assert.equal(runs.some((run) => run.routineId === onSuccessOnly.id), false);
  assert.equal(runs.find((run) => run.routineId === always.id)?.triggerSummary, "Triggered after \"Flaky\" (failed)");
});

test("chaining refuses a routine triggering itself or forming a cycle", () => {
  const env = setup("2026-11-15T08:00:00.000Z");
  env.scheduler.start();
  const first = env.scheduler.create(daily({ name: "First" }));
  const second = env.scheduler.create(daily({ name: "Second", trigger: { kind: "after-routine", sourceRoutineId: first.id, onStatus: "any" } }));
  assert.throws(() => env.scheduler.update(second.id, daily({ name: "Second", trigger: { kind: "after-routine", sourceRoutineId: second.id, onStatus: "any" } })), /itself/);
  assert.throws(() => env.scheduler.update(first.id, daily({ name: "First", trigger: { kind: "after-routine", sourceRoutineId: second.id, onStatus: "any" } })), /cycle/);
  assert.throws(() => env.scheduler.create(daily({ trigger: { kind: "after-routine", sourceRoutineId: "missing", onStatus: "any" } })), /existing source routine/);
});

test("repeated failures auto-pause a routine, and resuming clears the reason", async () => {
  const env = setup("2026-11-15T08:00:00.000Z", { reply: () => new Error("Usage limit reached"), bot: withGuardrails({ autoPauseAfterFailures: 2 }) });
  env.scheduler.start();
  const routine = env.scheduler.create(daily());
  env.scheduler.runNow(routine.id);
  await env.scheduler.idle();
  assert.deepEqual([env.store.get(routine.id)?.active, env.store.get(routine.id)?.consecutiveFailures], [true, 1]);
  env.scheduler.runNow(routine.id);
  await env.scheduler.idle();
  const paused = env.store.get(routine.id);
  assert.equal(paused?.active, false);
  assert.equal(paused?.nextRunAt, null);
  assert.equal(paused?.autoPausedReason, "Paused automatically after 2 consecutive failures: Usage limit reached");
  assert.equal(env.scheduler.list("ada").stats?.autoPausedCount, 1);

  const resumed = env.scheduler.setActive(routine.id, true);
  assert.deepEqual([resumed.active, resumed.consecutiveFailures, resumed.autoPausedReason], [true, 0, null]);
});

test("a success resets the failure count, and zero turns auto-pause off", async () => {
  let fail = true;
  const env = setup("2026-11-15T08:00:00.000Z", { reply: () => fail ? new Error("Flaky") : "Fine.", bot: withGuardrails({ autoPauseAfterFailures: 0 }) });
  env.scheduler.start();
  const routine = env.scheduler.create(daily());
  for (let attempt = 0; attempt < 4; attempt += 1) { env.scheduler.runNow(routine.id); await env.scheduler.idle(); }
  assert.deepEqual([env.store.get(routine.id)?.active, env.store.get(routine.id)?.consecutiveFailures], [true, 4]);
  fail = false;
  env.scheduler.runNow(routine.id);
  await env.scheduler.idle();
  assert.equal(env.store.get(routine.id)?.consecutiveFailures, 0);
});

const quietHours = (policy: "skip" | "defer"): BotGuardrails => ({ quietHours: { enabled: true, start: "08:30", end: "10:00", timezone: "UTC", policy } });

test("quiet hours skip a due run and keep the schedule moving", async () => {
  const env = setup("2026-11-15T08:00:00.000Z", { bot: withGuardrails(quietHours("skip")) });
  env.scheduler.start();
  const routine = env.scheduler.create(daily());
  env.advance("2026-11-15T09:00:00.000Z");
  env.scheduler.processDue();
  await env.scheduler.idle();
  const [run] = env.scheduler.list("ada").runs;
  assert.deepEqual([run.status, run.error], ["cancelled", "Skipped during quiet hours."]);
  assert.equal(env.store.get(routine.id)?.nextRunAt, "2026-11-16T09:00:00.000Z");
  assert.equal(submits(env).length, 0);
});

test("quiet hours can defer a due run to the end of the window", async () => {
  const env = setup("2026-11-15T08:00:00.000Z", { bot: withGuardrails(quietHours("defer")) });
  env.scheduler.start();
  const routine = env.scheduler.create(daily());
  env.advance("2026-11-15T09:00:00.000Z");
  env.scheduler.processDue();
  await env.scheduler.idle();
  assert.deepEqual(env.scheduler.list("ada").runs, []);
  assert.equal(env.store.get(routine.id)?.nextRunAt, "2026-11-15T10:00:00.000Z");

  env.advance("2026-11-15T10:00:00.000Z");
  env.scheduler.processDue();
  await env.scheduler.idle();
  const [run] = env.scheduler.list("ada").runs;
  assert.equal(run.status, "succeeded");
  assert.equal(env.store.get(routine.id)?.nextRunAt, "2026-11-16T09:00:00.000Z");
});

test("the daily run cap skips scheduled runs once reached", async () => {
  const env = setup("2026-11-15T08:00:00.000Z", { bot: withGuardrails({ maxRunsPerDay: 1 }) });
  env.scheduler.start();
  const routine = env.scheduler.create(daily({ schedule: { kind: "hourly", minute: 0 } }));
  env.advance("2026-11-15T09:00:00.000Z");
  env.scheduler.processDue();
  await env.scheduler.idle();
  env.advance("2026-11-15T10:00:00.000Z");
  env.scheduler.processDue();
  await env.scheduler.idle();
  const runs = env.scheduler.list("ada").runs;
  assert.deepEqual(runs.map((run) => run.status), ["cancelled", "succeeded"]);
  assert.match(runs[0].error ?? "", /daily routine limit \(1\/day\)/);
  assert.equal(env.store.get(routine.id)?.nextRunAt, "2026-11-15T11:00:00.000Z");
  const stats = env.scheduler.list("ada").stats;
  assert.deepEqual([stats?.runsLast24h, stats?.succeededLast7d, stats?.skippedLast7d], [1, 1, 1]);
});

test("while bots are paused routines are skipped with the reason, and resume on time afterwards", async () => {
  let paused: string | null = "Bots are paused.";
  const env = setup("2026-11-15T08:00:00.000Z", { paused: () => paused });
  env.scheduler.start();
  const routine = env.scheduler.create(daily({ schedule: { kind: "hourly", minute: 0 } }));
  assert.throws(() => env.scheduler.runNow(routine.id), /Bots are paused/);
  env.advance("2026-11-15T09:00:00.000Z");
  env.scheduler.processDue();
  await env.scheduler.idle();
  paused = null;
  env.advance("2026-11-15T10:00:00.000Z");
  env.scheduler.processDue();
  await env.scheduler.idle();
  assert.deepEqual(env.scheduler.list("ada").runs.map(({ status, error }) => [status, error]), [["succeeded", null], ["cancelled", "Bots are paused."]]);
  assert.equal(env.store.get(routine.id)?.active, true);
});
