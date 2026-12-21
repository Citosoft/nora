import { buildWorkingNow, isRunInProgress, WORKING_NOW_LIMIT } from "@/components/app/logic/work-home/workingNow";
import type { LoopRun } from "@shared/appTypes";
import type { ThreadNavigationRow } from "@/components/app/types/thread-workspace/ports.types";
import assert from "node:assert/strict";
import test from "node:test";

const thread = (id: string, updatedAt: string, bot?: ThreadNavigationRow["bot"]) => ({ id, title: `Thread ${id}`, updatedAt, bot: bot ?? null, target: { kind: "thread", conversationId: id } }) as unknown as ThreadNavigationRow;
const run = (id: string, status: LoopRun["status"], startedAt: string | null) => ({ id, status, projectId: "p1", startedAt, createdAt: "2026-12-14T00:00:00.000Z", definition: { name: `Run ${id}` } }) as unknown as LoopRun;

test("isRunInProgress covers preparing, running and pausing only", () => {
  assert.deepEqual((["preparing", "running", "pausing", "paused", "completed", "cancelled"] as const).map((status) => isRunInProgress({ status })), [true, true, true, false, false, false]);
});

test("buildWorkingNow merges threads and active runs, newest first, with the right owner", () => {
  const bot = { botId: "ops", name: "Ops", avatar: null } as unknown as ThreadNavigationRow["bot"];
  const rows = buildWorkingNow([thread("a", "2026-12-14T08:00:00.000Z", bot), thread("b", "2026-12-14T06:00:00.000Z")],
    [run("r1", "running", "2026-12-14T07:00:00.000Z"), run("r2", "paused", "2026-12-14T09:00:00.000Z"), run("r3", "preparing", null)]);
  assert.deepEqual(rows.map((row) => row.id), ["thread:a", "run:r1", "thread:b", "run:r3"]);
  assert.deepEqual(rows[0].owner, { kind: "bot", bot: { id: "ops", name: "Ops", avatar: null } });
  assert.deepEqual(rows[1].owner, { kind: "nora" });
  assert.deepEqual(rows[1].open, { kind: "inbox", target: { kind: "workflow", projectId: "p1", runId: "r1" } });
  assert.equal(rows[1].title, "Run r1");
});

test("buildWorkingNow caps the list", () => {
  const many = Array.from({ length: WORKING_NOW_LIMIT + 3 }, (_, index) => thread(`t${index}`, `2026-12-14T08:0${index}:00.000Z`));
  assert.equal(buildWorkingNow(many, []).length, WORKING_NOW_LIMIT);
});
