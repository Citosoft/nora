import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { DatabaseSync } from "node:sqlite";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { countActiveRuns, waitIdle } from "@main/server/waitIdle";

test("only runs that are under way count as working", async (t) => {
  const directory = await mkdtemp(path.join(os.tmpdir(), "nora-idle-"));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const file = path.join(directory, "execution.sqlite");
  assert.equal(countActiveRuns(file), 0);
  const database = new DatabaseSync(file);
  database.exec("CREATE TABLE conversation_runs (state TEXT NOT NULL); INSERT INTO conversation_runs VALUES ('completed'), ('running'), ('awaiting-input'), ('queued')");
  database.close();
  assert.equal(countActiveRuns(file), 2);
});

test("an update waits for agents to finish and says when their number changes", async () => {
  const counts = [2, 2, 1, 0];
  const reported: number[] = [];
  await waitIdle({ count: () => counts.shift() ?? 0, onWaiting: (working) => reported.push(working), delay: async () => undefined, signal: new AbortController().signal });
  assert.deepEqual(reported, [2, 1]);
});

test("a cancelled update never goes ahead, even once the agents have finished", async () => {
  const cancel = new AbortController();
  const counts = [1, 0];
  await assert.rejects(waitIdle({ count: () => counts.shift() ?? 0, onWaiting: () => undefined, delay: async () => cancel.abort(), signal: cancel.signal }), /cancelled/);
});
