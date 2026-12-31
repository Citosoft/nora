import assert from "node:assert/strict";
import test from "node:test";
import { routinesProblem, routineWorkspaces } from "@/components/app/logic/routines/computers";
import { createRemoteRoutineSource } from "@/components/app/logic/routines/remoteSource";
import type { RemoteHostIdentity } from "@/components/app/types/remoteRuntimes.types";
import type { ComputerRoutinesRequest } from "@shared/types/remote-access/botRoutines.types";
import type { NativeWorkspace } from "@shared/types/personalization/workspaces.types";
import { bot } from "../../shared/bots/fixtures";

const RANGE = { from: "2026-11-16T00:00:00.000Z", to: "2026-11-23T00:00:00.000Z" };

function fixture(fails = false) {
  const sent: ComputerRoutinesRequest[] = [];
  const timers = new Set<() => void>();
  const source = createRemoteRoutineSource({
    async request(input) {
      sent.push(input);
      if (fails) throw new Error("Studio is not connected.");
      return input.kind === "calendar" ? { kind: "calendar", calendar: { ...input.range, routines: [], entries: [] } } : { kind: "list", list: { routines: [], runs: [] } };
    },
    repeat(callback) { timers.add(callback); return () => { timers.delete(callback); }; }
  });
  return { source, sent, timers, tick: () => { for (const callback of [...timers]) callback(); } };
}

test("a change made here is read again by views of that bot and of every bot", async () => {
  const { source } = fixture();
  const seen: string[] = [];
  source.follow("rex", () => seen.push("rex"));
  source.follow("nova", () => seen.push("nova"));
  source.follow(null, () => seen.push("calendar"));
  await source.request({ kind: "list", botId: "rex" });
  assert.deepEqual(seen, [], "reading changes nothing");
  await source.request({ kind: "run-now", botId: "rex", id: "brief" });
  assert.deepEqual(seen, ["rex", "calendar"]);
});

test("a change that failed is not announced", async () => {
  const { source } = fixture(true);
  let calls = 0;
  source.follow(null, () => { calls += 1; });
  await assert.rejects(source.request({ kind: "remove", botId: "rex", id: "brief" }), /not connected/);
  assert.equal(calls, 0);
});

test("routines are read again now and then, by one timer, only while something shows them", async () => {
  const { source, timers, tick, sent } = fixture();
  let calls = 0;
  const stops = [source.follow("rex", () => { calls += 1; }), source.follow(null, () => { calls += 1; })];
  assert.equal(timers.size, 1);
  tick();
  assert.equal(calls, 2);
  for (const stop of stops) stop();
  assert.equal(timers.size, 0);
  source.follow("rex", () => {});
  assert.equal(timers.size, 1, "following again starts it again");
  await source.calendar(RANGE);
  assert.deepEqual(sent, [{ kind: "calendar", range: RANGE }]);
});

test("a computer's routines can be managed only while it is connected and new enough", () => {
  const studio = (status: "online" | "offline", routines: boolean): Pick<RemoteHostIdentity, "name" | "connection" | "offers"> => ({ name: "Studio",
    connection: status === "online" ? { status } : { status, message: "Asleep." }, offers: { files: true, terminals: true, bots: true, routines, software: false } });
  assert.equal(routinesProblem(null), null);
  assert.equal(routinesProblem(studio("online", true)), null);
  assert.match(routinesProblem(studio("online", false)) ?? "", /Update Nora on Studio/);
  assert.match(routinesProblem(studio("offline", true)) ?? "", /Studio is not connected/);
});

test("another computer offers the workspaces work starts in, and the one a routine already uses", () => {
  const workspaces = [{ id: "personal", kind: "personal" }, { id: "api", kind: "project" }, { id: "web", kind: "project" }] as unknown as NativeWorkspace[];
  const ids = (remote: boolean, usedId: string | null, owner = bot("rex")) => routineWorkspaces(owner, workspaces, remote, usedId).map((entry) => entry.id);
  assert.deepEqual(ids(false, null), ["personal", "api", "web"]);
  assert.deepEqual(ids(true, null), ["api", "web"]);
  assert.deepEqual(ids(true, "personal"), ["personal", "api", "web"]);
  assert.deepEqual(ids(true, null, { ...bot("rex"), scope: { kind: "workspace", workspaceId: "web", storage: "private" } }), ["web"]);
});
