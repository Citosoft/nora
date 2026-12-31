import assert from "node:assert/strict";
import test from "node:test";
import { RoutineScheduleError } from "@shared/bots/routines/schedule";
import { putStoredBot } from "@shared/bots/settingsMutations";
import { botNotificationsResponseSchema, botRoutinesResponseSchema } from "@shared/remote-access/botProfile";
import { RUNTIME_ROUTES } from "@shared/remote-access/runtimeApi";
import type { Routine, RoutineRun } from "@shared/types/bots/routines.types";
import type { TestContext } from "node:test";
import { bot } from "../../shared/bots/fixtures";
import { runtimeFixture } from "./runtimeFixture";

const NOW = "2026-11-16T09:00:00.000Z";
const routine = (id: string, overrides: Partial<Routine> = {}): Routine => ({ id, botId: "rex", name: id, instruction: "Summarise the inbox.", active: true, timezone: "Europe/London",
  schedule: { kind: "weekdays", time: "09:00" }, workspaceId: "project", runIn: "chat", missedPolicy: "skip", nextRunAt: NOW, threadId: null, createdAt: NOW, updatedAt: NOW, ...overrides });
const run = (id: string, status: RoutineRun["status"], overrides: Partial<RoutineRun> = {}): RoutineRun => ({ id, routineId: "brief", botId: "rex", kind: "scheduled", scheduledFor: NOW,
  routineName: "brief", status, error: null, missed: null, conversationId: null, createdAt: NOW, updatedAt: NOW, ...overrides });

function setup(t: TestContext) {
  const f = runtimeFixture(t);
  f.boot.personalization.bots = putStoredBot(putStoredBot(f.boot.personalization.bots, bot("rex")), bot("nova"));
  const routines = [routine("brief"), routine("once")];
  const runs: RoutineRun[] = [];
  const muted = new Set<string>();
  const started: string[] = [];
  const unused = () => { throw new Error("Phones do not use this"); };
  f.options.routines = {
    calendar: unused, create: unused, update: unused, remove: unused,
    list: (botId) => ({ routines: routines.filter((entry) => entry.botId === botId), runs }),
    setActive(id, active) {
      if (id === "once" && active) throw new RoutineScheduleError("Choose a date and time in the future first.");
      const index = routines.findIndex((entry) => entry.id === id);
      return routines[index] = { ...routines[index], active, nextRunAt: active ? NOW : null };
    },
    runNow(id) { started.push(id); const next = run("manual", "queued", { routineId: id }); runs.unshift(next); return next; }
  };
  f.options.botNotifications = { computerEnabled: () => true, muted: { has: (id) => muted.has(id), set: (id, value) => { if (value) muted.add(id); else muted.delete(id); } } };
  return { ...f, routines, runs, started };
}

test("a bot's routines say when they run, what is running and how the last run ended", async (t) => {
  const f = setup(t);
  f.runs.push(run("missed", "cancelled", { missed: { count: 2, until: null } }), run("waiting", "needs-attention"), run("done", "failed"), run("older", "succeeded"));
  const [brief, once] = botRoutinesResponseSchema.parse(await (await f.request(RUNTIME_ROUTES.botRoutines("rex"))).json()).routines;
  assert.deepEqual([brief.when, brief.current, brief.lastRun?.status], ["Weekdays at 09:00", "needs-attention", "failed"]);
  assert.deepEqual([once.current, once.lastRun], [null, null]);
  assert.equal((await f.request(RUNTIME_ROUTES.botRoutines("stranger"))).status, 404);
  assert.equal((await f.request(RUNTIME_ROUTES.botRoutines("nora"))).status, 200);
});

test("routines can be paused, resumed and started, but only through their own bot", async (t) => {
  const f = setup(t);
  const act = (botId: string, routineId: string, action: string) => f.request(RUNTIME_ROUTES.botRoutines(botId), { routineId, action });
  const paused = botRoutinesResponseSchema.parse(await (await act("rex", "brief", "pause")).json());
  assert.deepEqual([paused.routines[0].active, paused.routines[0].nextRunAt], [false, null]);
  assert.equal((await act("rex", "brief", "run")).status, 200);
  assert.equal((await act("rex", "brief", "run")).status, 409);
  assert.equal((await act("nova", "brief", "run")).status, 404);
  assert.deepEqual(f.started, ["brief"]);
  const refused = await act("rex", "once", "resume");
  assert.equal(refused.status, 400);
  assert.match((await refused.json()).error.message, /in the future/);
  assert.equal((await act("rex", "brief", "delete")).status, 400);
  assert.deepEqual(f.audit.map(({ action, outcome }) => [action, outcome]), [["update-routine", "accepted"], ["run-routine", "accepted"], ["run-routine", "rejected"],
    ["run-routine", "rejected"], ["update-routine", "rejected"]]);
});

test("notifications are turned off for one bot at a time", async (t) => {
  const f = setup(t);
  const read = async (response: Promise<Response>) => botNotificationsResponseSchema.parse(await (await response).json());
  assert.deepEqual(await read(f.request(RUNTIME_ROUTES.botNotifications("rex"))), { enabled: true, computerEnabled: true });
  assert.equal((await read(f.request(RUNTIME_ROUTES.botNotifications("rex"), { enabled: false }))).enabled, false);
  assert.equal((await read(f.request(RUNTIME_ROUTES.botNotifications("nova")))).enabled, true);
  assert.equal((await read(f.request(RUNTIME_ROUTES.botNotifications("rex"), { enabled: true }))).enabled, true);
});

test("both are only offered by computers that support them", async (t) => {
  const f = setup(t);
  const offered = async (): Promise<string[]> => (await (await f.request(RUNTIME_ROUTES.info)).json()).capabilities.filter((name: string) => name === "bots.routines" || name === "bots.notifications");
  assert.deepEqual(await offered(), ["bots.routines", "bots.notifications"]);
  f.options.routines = undefined; f.options.botNotifications = undefined;
  assert.deepEqual(await offered(), []);
  assert.equal((await f.request(RUNTIME_ROUTES.botRoutines("rex"))).status, 503);
});
