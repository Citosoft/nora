import assert from "node:assert/strict";
import test from "node:test";
import { openRoutineStore } from "@main/bots/routines/store";
import { daily, setup } from "./routineHarness";

test("a new routine is scheduled for its next occurrence and runs in its own reusable thread", async () => {
  const env = setup("2026-11-15T08:00:00.000Z");
  env.scheduler.start();
  const routine = env.scheduler.create(daily());
  assert.equal(routine.nextRunAt, "2026-11-15T09:00:00.000Z");
  assert.ok(env.timers.some((timer) => timer.at === Date.parse("2026-11-15T09:00:00.000Z")));

  env.advance("2026-11-15T09:00:05.000Z");
  env.scheduler.processDue();
  await env.scheduler.idle();
  const [run] = env.scheduler.list("ada").runs;
  assert.equal(run.status, "succeeded");
  assert.equal(run.kind, "scheduled");
  assert.equal(run.scheduledFor, "2026-11-15T09:00:00.000Z");
  const saved = env.store.get(routine.id);
  assert.equal(saved?.nextRunAt, "2026-11-16T09:00:00.000Z");
  assert.ok(saved?.threadId);
  assert.equal(run.conversationId, saved?.threadId);
  const submit = env.fake.commands.find((command) => command.kind === "submit");
  assert.match(submit?.kind === "submit" ? submit.instruction : "", /routine "Morning", scheduled for .*\n\nSummarise the inbox\./);

  env.advance("2026-11-16T09:00:01.000Z");
  env.scheduler.processDue();
  await env.scheduler.idle();
  assert.equal(env.fake.commands.filter((command) => command.kind === "create").length, 1, "the routine thread is reused");
  assert.ok(env.changed.every((id) => id === "ada"));
  assert.deepEqual(env.errors, []);
});

test("chat routines post into the bot's direct chat, creating it once", async () => {
  const env = setup("2026-11-15T08:00:00.000Z");
  env.scheduler.start();
  const routine = env.scheduler.create(daily({ runIn: "chat" }));
  env.scheduler.runNow(routine.id);
  await env.scheduler.idle();
  const create = env.fake.commands.find((command) => command.kind === "create");
  assert.deepEqual(create?.kind === "create" ? create.direct : null, { botId: "ada", workspaceId: "app" });
  const submit = env.fake.commands.find((command) => command.kind === "submit");
  assert.equal(submit?.kind === "submit" ? submit.workspaceId : null, "app", "chat runs are pinned to the routine's workspace");
  assert.equal(env.scheduler.list("ada").runs[0].kind, "manual");
  assert.equal(env.store.get(routine.id)?.nextRunAt, "2026-11-15T09:00:00.000Z", "run now leaves the schedule alone");
});

test("occurrences missed while Nora was closed are summarised on one skipped run", () => {
  const store = openRoutineStore(":memory:");
  const first = setup("2026-11-10T08:00:00.000Z", { store });
  first.scheduler.start();
  const routine = first.scheduler.create(daily());
  first.scheduler.stop();

  const second = setup("2026-11-15T12:00:00.000Z", { store });
  second.scheduler.start();
  const [run] = second.scheduler.list("ada").runs;
  assert.equal(run.status, "cancelled");
  assert.deepEqual(run.missed, { count: 6, until: "2026-11-15T09:00:00.000Z" });
  assert.equal(store.get(routine.id)?.nextRunAt, "2026-11-16T09:00:00.000Z");
});

test("run-once runs the newest missed occurrence when Nora opens", async () => {
  const store = openRoutineStore(":memory:");
  const first = setup("2026-11-10T08:00:00.000Z", { store });
  first.scheduler.start();
  const routine = first.scheduler.create(daily({ missedPolicy: "run-once" }));
  first.scheduler.stop();

  const second = setup("2026-11-12T12:00:00.000Z", { store });
  second.scheduler.start();
  second.timers.find((timer) => timer.at === second.now)?.callback();
  await second.scheduler.idle();
  const runs = second.scheduler.list("ada").runs;
  assert.deepEqual(runs.map((run) => [run.status, run.scheduledFor]), [["succeeded", "2026-11-12T09:00:00.000Z"], ["cancelled", "2026-11-10T09:00:00.000Z"]]);
  assert.deepEqual(runs[1].missed, { count: 2, until: "2026-11-11T09:00:00.000Z" });
  assert.equal(store.get(routine.id)?.nextRunAt, "2026-11-13T09:00:00.000Z");
});

test("runs left unfinished by a previous session are marked interrupted", () => {
  const store = openRoutineStore(":memory:");
  const first = setup("2026-11-15T08:00:00.000Z", { store, reply: () => null });
  first.scheduler.start();
  first.scheduler.runNow(first.scheduler.create(daily()).id);
  first.scheduler.stop();
  const second = setup("2026-11-15T08:05:00.000Z", { store });
  second.scheduler.start();
  assert.equal(second.scheduler.list("ada").runs[0].status, "interrupted");
});

test("an occurrence is skipped while the previous run is still going", () => {
  const env = setup("2026-11-15T08:00:00.000Z", { reply: () => null });
  env.scheduler.start();
  const routine = env.scheduler.create(daily({ schedule: { kind: "interval", amount: 1, unit: "hours", anchorAt: "2026-11-15T08:00:00.000Z" } }));
  env.advance("2026-11-15T09:00:00.000Z");
  env.scheduler.processDue();
  env.advance("2026-11-15T10:00:00.000Z");
  env.scheduler.processDue();
  const runs = env.scheduler.list("ada").runs;
  assert.equal(runs[0].status, "cancelled");
  assert.match(runs[0].error ?? "", /previous run/);
  assert.throws(() => env.scheduler.runNow(routine.id), /already running/);
});

test("one-time routines pause after running, and pausing clears the next run", async () => {
  const env = setup("2026-11-15T08:00:00.000Z");
  env.scheduler.start();
  const once = env.scheduler.create(daily({ schedule: { kind: "once", date: "2026-11-15", time: "10:00" }, missedPolicy: "run-once" }));
  env.advance("2026-11-15T10:00:00.000Z");
  env.scheduler.processDue();
  await env.scheduler.idle();
  assert.deepEqual([env.store.get(once.id)?.active, env.store.get(once.id)?.nextRunAt], [false, null]);
  assert.throws(() => env.scheduler.setActive(once.id, true), /future/);

  const routine = env.scheduler.create(daily());
  assert.equal(env.scheduler.setActive(routine.id, false).nextRunAt, null);
  assert.equal(env.scheduler.setActive(routine.id, true).nextRunAt, "2026-11-16T09:00:00.000Z");
});

test("routines are refused for unavailable bots, closed workspaces and past one-off times", () => {
  const env = setup("2026-11-15T08:00:00.000Z");
  assert.throws(() => env.scheduler.create(daily({ botId: "rex" })), /not available/);
  assert.throws(() => env.scheduler.create(daily({ workspaceId: "site" })), /open in Nora/);
  assert.throws(() => env.scheduler.create(daily({ schedule: { kind: "once", date: "2026-11-14", time: "09:00" } })), /future/);
});

test("a failed run records the provider's message, and deleting a routine removes its history", async () => {
  const env = setup("2026-11-15T08:00:00.000Z", { reply: () => new Error("Usage limit reached") });
  env.scheduler.start();
  const routine = env.scheduler.create(daily());
  env.scheduler.runNow(routine.id);
  await env.scheduler.idle();
  assert.deepEqual([env.scheduler.list("ada").runs[0].status, env.scheduler.list("ada").runs[0].error], ["failed", "Usage limit reached"]);
  env.scheduler.remove(routine.id);
  const after = env.scheduler.list("ada");
  assert.deepEqual([after.routines, after.runs], [[], []]);
});

test("a batch of paused routine presets stays idle until explicitly enabled", async () => {
  const env = setup("2026-11-15T08:00:00.000Z");
  env.scheduler.start();
  const routines = env.scheduler.createMany([daily({ active: false }), daily({ name: "Weekly", active: false })]);
  assert.equal(env.store.count("ada"), 2);
  assert.ok(routines.every((routine) => !routine.active && routine.nextRunAt === null));
  env.advance("2026-11-16T09:00:00.000Z");
  env.scheduler.processDue();
  await env.scheduler.idle();
  assert.equal(env.fake.commands.length, 0);
  assert.deepEqual(env.scheduler.list("ada").runs, []);
  assert.ok(env.scheduler.setActive(routines[0].id, true).nextRunAt);
  env.scheduler.stop(); env.store.close();
});

test("routine batches validate all inputs and the combined limit before writing", () => {
  const env = setup("2026-11-15T08:00:00.000Z");
  assert.throws(() => env.scheduler.createMany([daily({ active: false }), daily({ workspaceId: "missing", active: false })]), /open in Nora/);
  assert.equal(env.store.count("ada"), 0);
  assert.deepEqual(env.changed, []);
  env.scheduler.createMany(Array.from({ length: 19 }, () => daily({ active: false })));
  assert.throws(() => env.scheduler.createMany([daily({ active: false }), daily({ active: false })]), /at most/);
  assert.equal(env.store.count("ada"), 19);
  env.store.close();
});

test("routine storage rolls back earlier batch rows if a later row is invalid", () => {
  const env = setup("2026-11-15T08:00:00.000Z");
  const original = env.scheduler.create(daily({ active: false }));
  assert.throws(() => env.store.putMany([{ ...original, id: "first" }, { ...original, id: "bad", name: "" }]));
  assert.deepEqual(env.store.list("ada").map((routine) => routine.id), [original.id]);
  env.store.close();
});

test("Nora can own a routine: it runs in a Nora thread, not a bot thread", async () => {
  const env = setup("2026-11-15T08:00:00.000Z");
  const routine = env.scheduler.create(daily({ botId: "nora", name: "Morning briefing" }));
  env.scheduler.runNow(routine.id);
  await env.scheduler.idle();
  const [run] = env.scheduler.list("nora").runs;
  assert.equal(run.status, "succeeded");
  const created = env.fake.commands.find((command) => command.kind === "create");
  assert.ok(created?.kind === "create" && !created.botId, "Nora's routine thread has no bot");
  assert.equal(env.store.get(routine.id)?.threadId, run.conversationId);
  assert.deepEqual(env.changed.includes("nora"), true);
});
