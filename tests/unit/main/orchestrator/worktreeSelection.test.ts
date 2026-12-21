import { createInitialState } from "@main/orchestrator/createAppInitialState";
import { resolveLaunchBranchCheckout } from "@main/orchestrator/launchBranchCheckout";
import { createWorktreeSelectionHelpers } from "@main/orchestrator/worktreeSelection";
import { createProject, rootWorktree, session, timestamp } from "./worktreeFixture";
import type { CreateAgentPayload } from "@shared/appTypes";
import assert from "node:assert/strict";
import test from "node:test";

const newWorktreePayload: CreateAgentPayload = {
  toolId: "codex",
  name: "Agent",
  task: "",
  commandOverride: "",
  mode: "write",
  target: { kind: "new" }
};

function createHelpers(createdWorktrees: string[]) {
  return createWorktreeSelectionHelpers({
    nowIso: () => timestamp,
    getSnapshot: () => ({ ...createInitialState(), workspaces: [{ project: createProject("git"), sessions: [session], worktrees: [rootWorktree], agents: [], terminals: [] }] }),
    createInitialSessionState: async () => {
      throw new Error("A session already exists.");
    },
    getOrCreateRootWorktree: async () => rootWorktree,
    planManagedWorktree: () => ({ ...rootWorktree, id: "planned", path: "/managed/planned" }),
    createWorktree: async (_project, _session, _agentName, planned) => {
      createdWorktrees.push(planned?.id ?? "unplanned");
      return planned ?? rootWorktree;
    },
    isWindowsUncPath: () => false
  });
}

test("resolveWorktreeForSpawn launches plain-folder agents in the project root instead of a new worktree", async () => {
  const createdWorktrees: string[] = [];
  const helpers = createHelpers(createdWorktrees);

  const result = await helpers.resolveWorktreeForSpawn(createProject("none"), newWorktreePayload, "Agent");

  assert.equal(result.worktree.id, rootWorktree.id);
  assert.equal(result.createdWorktree, false);
  assert.deepEqual(createdWorktrees, []);
});

test("resolveWorktreeForSpawn still creates new worktrees for git projects", async () => {
  const createdWorktrees: string[] = [];
  const helpers = createHelpers(createdWorktrees);

  const result = await helpers.resolveWorktreeForSpawn(createProject("git"), newWorktreePayload, "Agent");

  assert.equal(result.createdWorktree, true);
  assert.deepEqual(createdWorktrees, ["planned"]);
});

test("resolveLaunchBranchCheckout ignores branch checkouts for plain folders", () => {
  const branchCheckout = { mode: "new" as const, branchName: " feature/x " };

  assert.equal(resolveLaunchBranchCheckout(createProject("none"), branchCheckout), null);
  assert.deepEqual(resolveLaunchBranchCheckout(createProject("git"), branchCheckout), { mode: "new", branchName: "feature/x" });
  assert.equal(resolveLaunchBranchCheckout(createProject("git"), { mode: "existing", branchName: "  " }), null);
});
