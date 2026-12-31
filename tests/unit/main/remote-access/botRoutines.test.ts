import assert from "node:assert/strict";
import test from "node:test";
import { runtimeInfoSchema } from "@shared/remote-access/runtimeApi";
import { computerRoutinesResponseSchema } from "@shared/remote-access/botRoutines";
import type { ComputerRoutinesRequest } from "@shared/types/remote-access/botRoutines.types";
import type { RoutineList } from "@shared/types/bots/routines.types";
import { daily, setup } from "../bots/routineHarness";
import { runtimeFixture } from "./runtimeFixture";

const ROUTE = "/v1/bots/routines";

/** The fixture's computer with a real scheduler, whose bot "ada" works in the workspace "app". */
function routinesFixture(t: Parameters<typeof runtimeFixture>[0]) {
  const f = runtimeFixture(t);
  const harness = setup("2026-11-16T08:00:00.000Z");
  f.options.routines = harness.scheduler;
  const send = (request: ComputerRoutinesRequest, headers?: Record<string, string>) => f.request(ROUTE, request, headers);
  const list = async (request: ComputerRoutinesRequest): Promise<RoutineList> => {
    const response = await send(request);
    assert.equal(response.status, 200);
    const reply = computerRoutinesResponseSchema.parse(await response.json());
    assert.ok(reply.kind === "list");
    return reply.list;
  };
  const refusal = async (request: ComputerRoutinesRequest): Promise<[number, string]> => {
    const response = await send(request);
    return [response.status, (await response.json()).error.message];
  };
  return { ...f, harness, send, list, refusal };
}

test("another desktop's routine requests need the capability and the account that owns the computer", async (t) => {
  const plain = runtimeFixture(t);
  const capabilities = async (f: Pick<typeof plain, "request">) => runtimeInfoSchema.parse(await (await f.request("/v1/runtime/info")).json()).capabilities;
  assert.equal((await capabilities(plain)).includes("routines.manage"), false);
  assert.equal((await plain.request(ROUTE, { kind: "list", botId: "ada" })).status, 503);
  const f = routinesFixture(t);
  assert.equal((await capabilities(f)).includes("routines.manage"), true);
  const request: ComputerRoutinesRequest = { kind: "create", routine: daily() };
  assert.equal((await f.send(request, { Authorization: "" })).status, 401);
  assert.equal((await f.send(request, { Authorization: "Bearer other.token.signature" })).status, 403);
  assert.deepEqual((await f.list({ kind: "list", botId: "ada" })).routines, []);
});

test("a routine is created, edited, paused, run and removed, and each change is noted", async (t) => {
  const f = routinesFixture(t);
  const [created] = (await f.list({ kind: "create", routine: daily({ timezone: "Europe/London" }) })).routines;
  assert.ok(created);
  assert.equal(created.timezone, "Europe/London", "it keeps the timezone it was given, not this computer's");
  const { id } = created;
  assert.equal((await f.list({ kind: "update", botId: "ada", id, routine: daily({ name: "Evening", schedule: { kind: "daily", time: "18:00" } }) })).routines[0]?.name, "Evening");
  assert.equal((await f.list({ kind: "set-active", botId: "ada", id, active: false })).routines[0]?.active, false);
  assert.equal((await f.list({ kind: "run-now", botId: "ada", id })).runs[0]?.kind, "manual");
  await f.harness.scheduler.idle();
  assert.deepEqual((await f.list({ kind: "remove", botId: "ada", id })).routines, []);
  assert.deepEqual(f.audit.map((entry) => [entry.action, entry.outcome, entry.targetId]), [["update-routine", "accepted", "ada"], ["update-routine", "accepted", id],
    ["update-routine", "accepted", id], ["run-routine", "accepted", id], ["update-routine", "accepted", id]]);
});

test("a refused change says why and changes nothing", async (t) => {
  const f = routinesFixture(t);
  const [created] = (await f.list({ kind: "create", routine: daily() })).routines;
  assert.ok(created);
  assert.deepEqual(await f.refusal({ kind: "remove", botId: "nova", id: created.id }), [400, "This routine no longer exists."], "only through the bot that owns it");
  assert.deepEqual(await f.refusal({ kind: "create", routine: daily({ workspaceId: "gone" }) }), [400, "Choose a workspace that is open in Nora."]);
  assert.deepEqual(await f.refusal({ kind: "create", routine: daily({ schedule: { kind: "once", date: "2026-11-15", time: "09:00" } }) }), [400, "Choose a date and time in the future."]);
  assert.equal((await f.list({ kind: "list", botId: "ada" })).routines.length, 1);
  assert.equal(f.audit.at(-1)?.outcome, "rejected");
});

test("an unexpected failure does not reach the other computer", async (t) => {
  const f = routinesFixture(t);
  f.options.routines = { ...f.harness.scheduler, list() { throw new Error("SQLITE_CORRUPT /home/someone/state"); } };
  const [status, message] = await f.refusal({ kind: "list", botId: "ada" });
  assert.equal(status, 503);
  assert.doesNotMatch(message, /SQLITE/);
});

test("the calendar lists every bot's routines and planned runs in the range", async (t) => {
  const f = routinesFixture(t);
  await f.list({ kind: "create", routine: daily() });
  await f.list({ kind: "create", routine: daily({ botId: "nora", name: "Tidy" }) });
  const response = await f.send({ kind: "calendar", range: { from: "2026-11-17T00:00:00.000Z", to: "2026-11-19T00:00:00.000Z" } });
  const reply = computerRoutinesResponseSchema.parse(await response.json());
  assert.ok(reply.kind === "calendar");
  assert.deepEqual(reply.calendar.routines.map(({ routine }) => routine.name).sort(), ["Morning", "Tidy"]);
  assert.equal(reply.calendar.entries.length, 4);
});
