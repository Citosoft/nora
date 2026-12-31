import assert from "node:assert/strict";
import { test } from "node:test";
import { resolveThreadRunTarget } from "@/components/app/logic/thread-workspace/runTarget";
import { createScriptTerminalPayload } from "@/components/app/logic/workspaceScripts";
import type { AppState, WorkspaceScriptLauncher, WorktreeRecord } from "@shared/appTypes";

const script = (scriptName: string): WorkspaceScriptLauncher => ({ id: `npm:${scriptName}`, packageManager: "npm", scriptName, command: `npm run ${scriptName}`, label: scriptName });
const worktree = (id: string, path: string, scripts: WorkspaceScriptLauncher[]): WorktreeRecord => ({ id, path, scripts }) as WorktreeRecord;

function snapshot(worktrees: WorktreeRecord[], projectScripts: WorkspaceScriptLauncher[] = []): Pick<AppState, "workspaces" | "project" | "projectScripts"> {
  const project = { id: "p", rootPath: "/repo" } as AppState["project"];
  return { project, projectScripts, workspaces: [{ project, worktrees }] as unknown as AppState["workspaces"] };
}

test("a thread in a worktree runs that worktree's dev script inside the worktree", () => {
  const state = snapshot([worktree("w1", "/wt/a", [script("build"), script("dev")])]);
  const run = resolveThreadRunTarget(state, { projectId: "p", path: "/wt/a" });
  assert.deepEqual(run?.target, { kind: "existing", worktreeId: "w1" });
  assert.equal(run?.script.scriptName, "dev");
  assert.deepEqual(createScriptTerminalPayload(run!.script, "zsh", run!.target).target, { kind: "existing", worktreeId: "w1" });
});

test("a thread in the primary checkout runs in the project root, preferring dev over start", () => {
  const state = snapshot([], [script("start"), script("dev")]);
  const run = resolveThreadRunTarget(state, { projectId: "p", path: "/repo" });
  assert.deepEqual(run?.target, { kind: "root" });
  assert.equal(run?.script.scriptName, "dev");
});

test("no run action without a known checkout, a matching workspace or a dev/start script", () => {
  const state = snapshot([worktree("w1", "/wt/a", [script("build")])]);
  assert.equal(resolveThreadRunTarget(state, { projectId: "p", path: "/wt/a" }), null);
  assert.equal(resolveThreadRunTarget(state, { projectId: "p", path: "/unknown" }), null);
  assert.equal(resolveThreadRunTarget(state, { projectId: "other", path: "/wt/a" }), null);
});
