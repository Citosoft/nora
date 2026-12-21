import { projectWorkspace } from "@main/orchestrator/projectWorkspace";
import type { CreateAgentPayload, SessionRecord, WorktreeRecord } from "@shared/appTypes";
import { resolveLaunchBranchCheckout } from "@main/orchestrator/launchBranchCheckout";
import type {
  PrepareLoopRunWorktreeDeps,
  PrepareLoopRunWorktreeInput,
  PreparedLoopRunWorktree
} from "@main/types/prepareLoopRunWorktree.types";

function buildWorktreePayload(input: PrepareLoopRunWorktreeInput): CreateAgentPayload {
  return {
    toolId: input.toolId,
    name: input.name,
    task: "Workflow run workspace",
    commandOverride: "",
    mode: "write",
    target: input.payload.target,
    branchCheckout: input.payload.branchCheckout ?? null,
    worktreeBranch: input.payload.worktreeBranch ?? null,
    prepareWorktree: input.payload.prepareWorktree ?? false,
    prepareCommand: input.payload.prepareCommand ?? "",
    launchSource: "loop"
  };
}

export async function prepareLoopRunWorktree(
  deps: PrepareLoopRunWorktreeDeps,
  input: PrepareLoopRunWorktreeInput
): Promise<PreparedLoopRunWorktree> {
  const state = deps.getSnapshot();
  const { projectId } = input.payload;
  const project = projectWorkspace(state, projectId)?.project;
  if (!project || project.location?.kind === "ssh") {
    throw new Error("Workflows require a registered local or mounted workspace.");
  }
  let retainFocus = state.project?.id !== projectId;
  const publish = (session: SessionRecord, worktree: WorktreeRecord, activeOnly = false) => {
    deps.updateState((current) => {
      const active = current.project?.id === projectId;
      if (!active) retainFocus = true;
      if (activeOnly && !active) return current;
      const workspace = projectWorkspace(current, projectId);
      if (!workspace || workspace.project.rootPath !== project.rootPath) {
        throw new Error("The workflow workspace is no longer available.");
      }
      const focus = active && !retainFocus;
      const existing = workspace.sessions.find((item) => item.id === session.id);
      const sessions = !focus && existing ? workspace.sessions : deps.upsertSession(workspace.sessions, {
        ...session, focusedWorktreeId: worktree.id, updatedAt: deps.nowIso(), lastUsedAt: deps.nowIso()
      });
      const worktrees = deps.upsertWorktree(workspace.worktrees, worktree);
      const summary = { ...workspace, sessions, worktrees };
      return {
        ...current,
        ...(active ? { sessions, worktrees } : {}),
        ...(focus ? { currentSessionId: session.id, errorMessage: null } : {}),
        workspaces: active ? deps.upsertWorkspaceSummary(current.workspaces, summary)
          : current.workspaces.map((item) => item.project.id === projectId ? summary : item)
      };
    });
  };

  const payload = buildWorktreePayload(input);
  const { session, worktree, createdWorktree } = await deps.resolveWorktreeForSpawn(
    project, payload, input.name, async (pendingSession, pendingWorktree) => {
      await input.onProgress?.(`Creating worktree ${pendingWorktree.branch}…`);
      publish(pendingSession, pendingWorktree, true);
    }
  );

  let activeWorktree = worktree;
  publish(session, activeWorktree, true);
  const branchCheckout = resolveLaunchBranchCheckout(project, payload.branchCheckout);

  if (branchCheckout) {
    await input.onProgress?.(
      branchCheckout.mode === "new" ? `Creating branch ${branchCheckout.branchName}…` : `Checking out ${branchCheckout.branchName}…`
    );
    await deps.checkoutBranchForLaunch(deps.getWorktreeTarget(project, activeWorktree), branchCheckout);
    activeWorktree = {
      ...activeWorktree,
      branch: branchCheckout.branchName,
      updatedAt: deps.nowIso(),
      lastUsedAt: deps.nowIso()
    };
    publish(session, activeWorktree, true);
  }

  const prepareCommand = (payload.prepareCommand || "").trim();
  if (createdWorktree && payload.prepareWorktree && prepareCommand) {
    await input.onProgress?.("Preparing worktree…");
    await deps.prepareWorktree(deps.getWorktreeTarget(project, activeWorktree), prepareCommand);
  }

  const latest = deps.getSnapshot();
  if (projectWorkspace(latest, projectId)?.project.rootPath !== project.rootPath) {
    throw new Error("The workflow workspace is no longer available.");
  }
  if (latest.project?.id === projectId) {
    // The user may have opened this workspace while the checkout was being prepared.
    if (!latest.worktrees.some((entry) => entry.id === activeWorktree.id && entry.status === activeWorktree.status)) {
      publish(session, activeWorktree);
    }
    await deps.persistWorkspaceState(deps.getSnapshot());
  } else {
    // The inactive summary lacks saved UI selections, so never persist it as a foreground session.
    await deps.persistBackgroundWorktree(activeWorktree);
    publish(session, activeWorktree);
  }

  return {
    sessionId: session.id,
    worktreeId: activeWorktree.id,
    worktreePath: activeWorktree.path
  };
}
