import assert from "node:assert/strict";
import test from "node:test";
import { cloneOnComputer } from "@/components/app/logic/remote-runtimes/cloneOnComputer";
import type { CloneState, WorkspacesRequest } from "@shared/types/remote-access/workspaces.types";

const cloneId = "00000000-0000-4000-8000-000000000001";
const running = (detail: string): CloneState => ({ status: "running", detail });

function fixture(answers: (CloneState | Error)[]) {
  const sent: WorkspacesRequest["kind"][] = []; const progress: string[] = [];
  const controller = new AbortController();
  const run = () => cloneOnComputer({ repository: "nora/app", parentPath: "/home/me", signal: controller.signal, onProgress: (detail) => progress.push(detail), wait: async () => {},
    async send(request) {
      sent.push(request.kind);
      const answer = answers.length > 1 ? answers.shift() : answers[0];
      if (!answer || answer instanceof Error) throw answer;
      return { kind: "clone", cloneId, state: answer };
    } });
  return { run, sent, progress, controller };
}

test("a clone is followed to its workspace through a dropped connection", async () => {
  const f = fixture([running("Starting"), new Error("offline"), running("50%"), { status: "done", workspaceId: "app" }]);
  assert.equal(await f.run(), "app");
  assert.deepEqual(f.progress, ["Starting", "50%"]);
  assert.deepEqual(f.sent, ["clone", "clone-status", "clone-status", "clone-status"]);
});

test("a clone that fails, or a computer that stays away, ends with the reason", async () => {
  await assert.rejects(fixture([running("Starting"), { status: "failed", message: "Repository not found." }]).run(), /Repository not found/);
  await assert.rejects(fixture([running("Starting"), new Error("Server is offline.")]).run(), /Server is offline/);
});

test("cancelling is asked for once and waits for the computer to stop", async () => {
  const f = fixture([running("Starting"), running("Stopping"), running("Stopping"), { status: "failed", message: "Clone cancelled." }]);
  f.controller.abort();
  await assert.rejects(f.run(), /Clone cancelled/);
  assert.deepEqual(f.sent, ["clone", "cancel-clone", "clone-status", "clone-status"]);
});

test("a cancel that did not arrive is sent again", async () => {
  const f = fixture([running("Starting"), new Error("offline"), running("Stopping"), { status: "failed", message: "Clone cancelled." }]);
  f.controller.abort();
  await assert.rejects(f.run(), /Clone cancelled/);
  assert.deepEqual(f.sent, ["clone", "cancel-clone", "cancel-clone", "clone-status"]);
});
