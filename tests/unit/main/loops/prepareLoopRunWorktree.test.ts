import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { workflowRunPlacement } from "@main/loops/launchRun";
import { prepareLoopRunWorktree } from "@main/loops/prepareLoopRunWorktree";
import { createInitialState } from "@main/orchestrator/createAppInitialState";
import { SessionIndexStore } from "@main/sessionIndexStore";
import type { PrepareLoopRunWorktreeDeps, PrepareLoopRunWorktreeInput } from "@main/types/prepareLoopRunWorktree.types";
import type { AppState, WorkspaceSummary } from "@shared/appTypes";
import { createProject, rootWorktree, session, timestamp } from "../orchestrator/worktreeFixture";

const project = createProject("git");
const workspace: WorkspaceSummary = { project, sessions: [session], worktrees: [rootWorktree], agents: [], terminals: [] };
const other = { ...createProject("none"), id: "other", rootPath: "/other" };
const checkout = { ...rootWorktree, path: "/managed/run", id: "run" };
const input: PrepareLoopRunWorktreeInput = {
  name: "Run", toolId: "codex",
  payload: { projectId: project.id, definitionId: "daily", objective: "Review", target: { kind: "new" } }
};

test("placement uses the target project even with no selection or a stale active summary", () => {
  const state = { ...createInitialState(), workspaces: [workspace] };
  assert.equal(workflowRunPlacement(state, project.id), "worktree");
  assert.equal(workflowRunPlacement({ ...state, project: other }, project.id), "worktree");
  assert.equal(workflowRunPlacement({ ...state, project: createProject("none") }, project.id), "project-folder");
  assert.equal(workflowRunPlacement(state, "missing"), "unavailable");
  const remote = { ...project, location: { kind: "ssh" as const, host: "example.org", user: "dev", port: null, remotePath: "/repo" } };
  assert.equal(workflowRunPlacement({ ...state, project: remote }, project.id), "unavailable");
  const folder = { ...workspace, project: createProject("none") };
  assert.equal(workflowRunPlacement({ ...state, project: other, workspaces: [folder] }, project.id), "project-folder");
});

for (const switchDuringSetup of [false, true]) {
  test(`background preparation preserves foreground state (switch during setup: ${switchDuringSetup})`, async (t) => {
    const dir = await mkdtemp(path.join(tmpdir(), "workflow-session-"));
    t.after(() => rm(dir, { recursive: true, force: true }));
    const store = new SessionIndexStore(path.join(dir, "index.json"), (id, key) => path.join(dir, id, key));
    await store.saveState({ session, projectId: project.id, focusedAgentId: null, focusedTerminalId: null,
      selectedChangePath: "keep.ts", selectedCommitHash: "abc", agents: [], terminals: [], worktrees: [rootWorktree] });
    const foreground: AppState = { ...createInitialState(), project: other, currentSessionId: "other-session",
      selectedChangePath: "other.ts", errorMessage: "keep", workspaces: [workspace] };
    let state: AppState = switchDuringSetup ? { ...foreground, ...workspace, currentSessionId: session.id } : foreground;
    const deps: PrepareLoopRunWorktreeDeps = {
      nowIso: () => timestamp, getSnapshot: () => state, updateState: update => { state = update(state); },
      resolveWorktreeForSpawn: async (target, _payload, _name, pending) => {
        assert.equal(target.id, project.id);
        if (switchDuringSetup) state = foreground;
        await pending?.(session, checkout);
        return { session, worktree: checkout, createdWorktree: true };
      },
      getWorktreeTarget: () => assert.fail(), checkoutBranchForLaunch: async () => assert.fail(),
      prepareWorktree: async () => assert.fail(), persistWorkspaceState: async () => assert.fail(),
      persistBackgroundWorktree: record => store.saveWorktree(record),
      upsertSession: () => assert.fail(), upsertWorkspaceSummary: () => assert.fail(),
      upsertWorktree: (items, item) => [item, ...items.filter(entry => entry.id !== item.id)]
    };
    const result = await prepareLoopRunWorktree(deps, input);
    assert.equal(result.worktreePath, checkout.path);
    assert.deepEqual(state, { ...foreground, workspaces: [{ ...workspace, worktrees: [checkout, rootWorktree] }] });
    const saved = await store.loadState(project.id, session.id);
    assert.deepEqual(saved?.worktrees, [checkout, rootWorktree]);
    assert.equal(saved?.selectedChangePath, "keep.ts");
    assert.equal(saved?.selectedCommitHash, "abc");
    assert.deepEqual(saved?.session, session);
    await Promise.all([store.saveWorktree(checkout), store.saveWorktree({ ...checkout, id: "second", path: "/managed/second" })]);
    const updated = await store.loadState(project.id, session.id);
    assert.deepEqual(updated?.worktrees.map(item => item.id), ["second", checkout.id, rootWorktree.id]);
  });
}
