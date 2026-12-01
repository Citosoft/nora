import { canonicalizeAppStateFromMain } from "@/components/app/logic/canonicalizeAppState";
import type {
  AgentSession,
  AppState,
  AppStateDelta,
  ChangeEntry,
  TerminalSession,
  VercelProjectSummary,
  WorkspaceSummary,
} from "@shared/appTypes";
import { isPathWithinComparableRoot, normalizeComparablePath } from "@shared/pathComparison";

export function isAbsolutePath(value: string): boolean {
  return /^[A-Za-z]:[\\/]/.test(value) || value.startsWith("\\\\") || value.startsWith("/");
}

export function joinWorkspacePath(rootPath: string, relativePath: string): string {
  if (!rootPath) {
    return relativePath;
  }
  if (isAbsolutePath(relativePath)) {
    return relativePath;
  }

  const useWindowsSeparators = /^[A-Za-z]:[\\/]/.test(rootPath) || rootPath.startsWith("\\\\");
  const separator = useWindowsSeparators ? "\\" : "/";
  const normalizedRoot = rootPath.replace(/[\\/]+$/, "");
  const normalizedRelative = useWindowsSeparators
    ? relativePath.replace(/\//g, "\\").replace(/^[\\]+/, "")
    : relativePath.replace(/\\/g, "/").replace(/^\/+/, "");

  return `${normalizedRoot}${separator}${normalizedRelative}`;
}

export function resolveCompletedTaskPath(taskPath: string): string {
  const normalized = taskPath.replace(/\\/g, "/");
  let nextNormalized = normalized;
  if (normalized.startsWith(".nora/tasks/completed/") || normalized.includes("/.nora/tasks/completed/")) {
    nextNormalized = normalized;
  } else if (normalized.startsWith(".nora/tasks/")) {
    nextNormalized = `.nora/tasks/completed/${normalized.slice(".nora/tasks/".length)}`;
  } else if (normalized.includes("/.nora/tasks/")) {
    nextNormalized = normalized.replace("/.nora/tasks/", "/.nora/tasks/completed/");
  }
  return taskPath.includes("\\") ? nextNormalized.replace(/\//g, "\\") : nextNormalized;
}

export function resolveIncompleteTaskPath(taskPath: string): string {
  const normalized = taskPath.replace(/\\/g, "/");
  let nextNormalized = normalized;
  if (normalized.startsWith(".nora/tasks/completed/")) {
    nextNormalized = `.nora/tasks/${normalized.slice(".nora/tasks/completed/".length)}`;
  } else if (normalized.includes("/.nora/tasks/completed/")) {
    nextNormalized = normalized.replace("/.nora/tasks/completed/", "/.nora/tasks/");
  }
  return taskPath.includes("\\") ? nextNormalized.replace(/\//g, "\\") : nextNormalized;
}

export function resolveTaskCompletionTogglePath(taskPath: string, completed: boolean): string {
  return completed ? resolveIncompleteTaskPath(taskPath) : resolveCompletedTaskPath(taskPath);
}

function normalizeComparableRepoUrl(value: string | null | undefined): string | null {
  if (!value) {
    return null;
  }

  return value.trim().replace(/\.git$/i, "").replace(/\/+$/, "").toLowerCase();
}

export function findSuggestedVercelProject(
  projects: VercelProjectSummary[],
  workspaceName: string,
  repo:
    | {
        provider: "github" | "gitlab";
        owner: string;
        name: string;
        webUrl: string;
      }
    | null
): VercelProjectSummary | null {
  const scored = projects
    .map((project) => {
      let score = 0;

      if (repo) {
        const linkRepoUrl = normalizeComparableRepoUrl(project.link?.repoUrl);
        const repoUrl = normalizeComparableRepoUrl(repo.webUrl);
        if (linkRepoUrl && repoUrl && linkRepoUrl === repoUrl) {
          score += 100;
        }
        if (
          project.link?.type === repo.provider &&
          project.link?.org?.toLowerCase() === repo.owner.toLowerCase() &&
          project.link?.repo?.toLowerCase() === repo.name.toLowerCase()
        ) {
          score += 100;
        }
      }

      if (project.name.trim().toLowerCase() === workspaceName.trim().toLowerCase()) {
        score += 35;
      }

      return { project, score };
    })
    .filter((entry) => entry.score > 0)
    .sort((left, right) => right.score - left.score);

  if (!scored.length) {
    return null;
  }

  if (scored[0].score >= 100) {
    return scored[0].project;
  }

  if (scored[0].score >= 35 && (scored[1]?.score ?? 0) < scored[0].score) {
    return scored[0].project;
  }

  return null;
}

export function canAutoLinkVercelProject(
  project: VercelProjectSummary | null,
  repo:
    | {
        provider: "github" | "gitlab";
        owner: string;
        name: string;
        webUrl: string;
      }
    | null
): boolean {
  if (!project || !repo) {
    return false;
  }

  const linkRepoUrl = normalizeComparableRepoUrl(project.link?.repoUrl);
  const repoUrl = normalizeComparableRepoUrl(repo.webUrl);
  return (
    !!linkRepoUrl &&
    !!repoUrl &&
    linkRepoUrl === repoUrl
  ) || (
    project.link?.type === repo.provider &&
    project.link?.org?.toLowerCase() === repo.owner.toLowerCase() &&
    project.link?.repo?.toLowerCase() === repo.name.toLowerCase()
  );
}

export function getFocusedAgent(snapshot: AppState): AgentSession | null {
  return snapshot.agents.find((agent) => agent.id === snapshot.focusedAgentId) ?? null;
}

export function getFocusedTerminal(snapshot: AppState): TerminalSession | null {
  return snapshot.terminals.find((terminal) => terminal.id === snapshot.focusedTerminalId) ?? null;
}

export function getFocusedWorkspace(snapshot: AppState): WorkspaceSummary | null {
  if (!snapshot.project) {
    return snapshot.workspaces[0] ?? null;
  }

  return (
    snapshot.workspaces.find((workspace) => workspace.project.id === snapshot.project?.id) ?? {
      project: snapshot.project,
      sessions: snapshot.sessions,
      worktrees: snapshot.worktrees,
      agents: snapshot.agents,
      terminals: snapshot.terminals
    }
  );
}

export function getWorkspaceSwitcherEntries(snapshot: AppState): WorkspaceSummary[] {
  const currentWorkspaceSummary =
    snapshot.project
      ? {
          project: snapshot.project,
          sessions: snapshot.sessions,
          worktrees: snapshot.worktrees,
          agents: snapshot.agents,
          terminals: snapshot.terminals
        } satisfies WorkspaceSummary
      : null;

  return [
    ...(currentWorkspaceSummary &&
    !snapshot.workspaces.some((workspace) => workspace.project.id === currentWorkspaceSummary.project.id)
      ? [currentWorkspaceSummary]
      : []),
    ...snapshot.workspaces
  ].map((workspace) =>
    currentWorkspaceSummary && workspace.project.id === currentWorkspaceSummary.project.id
      ? currentWorkspaceSummary
      : workspace
  );
}

export function getSelectedChange(snapshot: AppState): ChangeEntry | null {
  return snapshot.changes.find((change) => change.path === snapshot.selectedChangePath) ?? snapshot.changes[0] ?? null;
}

function normalizeWindowsPath(value: string): string {
  return normalizeComparablePath(value, { windows: true });
}

export function normalizeSnapshot(snapshot: AppState): AppState {
  return canonicalizeAppStateFromMain(snapshot);
}

export function applyStateDelta(snapshot: AppState, delta: AppStateDelta): AppState | null {
  const nextAgentsById = new Map(delta.changedAgents.map((agent) => [agent.id, agent]));
  const nextTerminalsById = new Map(delta.changedTerminals.map((terminal) => [terminal.id, terminal]));

  if ([...nextAgentsById.keys()].some((id) => !snapshot.agents.some((agent) => agent.id === id))) {
    return null;
  }
  if ([...nextTerminalsById.keys()].some((id) => !snapshot.terminals.some((terminal) => terminal.id === id))) {
    return null;
  }

  const agents = snapshot.agents.map((agent) => nextAgentsById.get(agent.id) || agent);
  const terminals = snapshot.terminals.map((terminal) => nextTerminalsById.get(terminal.id) || terminal);
  const workspaces = snapshot.workspaces.map((workspace) => ({
    ...workspace,
    agents: workspace.agents.map((agent) => nextAgentsById.get(agent.id) || agent),
    terminals: workspace.terminals.map((terminal) => nextTerminalsById.get(terminal.id) || terminal)
  }));

  return {
    ...snapshot,
    agents,
    terminals,
    workspaces,
    focusedAgentId: delta.focusedAgentId,
    focusedTerminalId: delta.focusedTerminalId,
    errorMessage: delta.errorMessage
  };
}

export function isRemoteMountedProject(snapshot: AppState | null): boolean {
  if (!snapshot?.project) {
    return false;
  }

  const projectPath = normalizeWindowsPath(snapshot.project.rootPath);
  return snapshot.activeRemoteMounts.some((mount) => {
    if (!mount.localMount) {
      return false;
    }
    return isPathWithinComparableRoot(projectPath, mount.localMount, { windows: true });
  });
}

