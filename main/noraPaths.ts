import os from "node:os";
import path from "node:path";

let noraRoot = path.join(os.homedir(), ".nora");

/** Set once at startup by `applyAppProfile`, before any path below is read. */
export function configureNoraRoot(root: string): void {
  noraRoot = root;
}

let userDataDirectory: string | null = null;

/** Set once at startup by a host that keeps large local files elsewhere, as the desktop app does. */
export function configureUserDataDirectory(directory: string): void {
  userDataDirectory = directory;
}

/** Holds downloaded models and their runtimes; inside the Nora root unless the host chose another place. */
export function getUserDataDirectory(): string {
  return userDataDirectory ?? path.join(getNoraRoot(), "data");
}

export function getNoraRoot(): string {
  return noraRoot;
}

export function getConfigDir(): string {
  return path.join(getNoraRoot(), "config");
}

export function getStateDir(): string {
  return path.join(getNoraRoot(), "state");
}

export function getBotsDir(): string {
  return path.join(getNoraRoot(), "bots");
}

export function getGlobalUserFilePath(): string {
  return path.join(getNoraRoot(), "USER.md");
}

export function getProjectsDir(): string {
  return path.join(getNoraRoot(), "projects");
}

export function getPersonalWorkspaceDir(): string {
  return path.join(getNoraRoot(), "Personal");
}

export function getRemoteMountsDir(): string {
  return path.join(getNoraRoot(), "mounts");
}

export function getRecentProjectsPath(): string {
  return path.join(getStateDir(), "recent-projects.json");
}

/** Which items "Migrate from another app" already brought in, so running it again doesn't duplicate them. */
export function getAppImportLedgerPath(): string {
  return path.join(getStateDir(), "app-import-ledger.json");
}

export function getToolConfigPath(): string {
  return path.join(getConfigDir(), "tool-config.json");
}

/** User keybinding overrides; kept apart from app settings so importers and sync never rewrite one through the other. */
export function getKeybindingsPath(): string {
  return path.join(getConfigDir(), "keybindings.json");
}

export function getAppSettingsPath(): string {
  return path.join(getConfigDir(), "app-settings.json");
}

export function getProjectsIndexPath(): string {
  return path.join(getStateDir(), "projects.json");
}

export function getSessionsIndexPath(): string {
  return path.join(getStateDir(), "sessions.json");
}

export function getProjectDir(projectId: string): string {
  return path.join(getProjectsDir(), projectId);
}

export function getProjectFile(projectId: string): string {
  return path.join(getProjectDir(projectId), "project.json");
}

export function getExternalHarnessThreadArchiveFile(projectId: string): string {
  return path.join(getProjectDir(projectId), "external-harness-thread-archive.json");
}

export function getWorkspaceSplitViewsPath(projectId: string): string {
  return path.join(getProjectDir(projectId), "split-views.json");
}

export function getSessionsDir(projectId: string): string {
  return path.join(getProjectDir(projectId), "sessions");
}

export function getSessionDir(projectId: string, sessionId: string): string {
  return path.join(getSessionsDir(projectId), sessionId);
}

export function getSessionFile(projectId: string, sessionId: string): string {
  return path.join(getSessionDir(projectId, sessionId), "session.json");
}

export function getWorktreesDir(projectId: string, sessionId: string): string {
  return path.join(getSessionDir(projectId, sessionId), "worktrees");
}

export function getWorktreeDir(projectId: string, sessionId: string, worktreeId: string): string {
  return path.join(getWorktreesDir(projectId, sessionId), worktreeId);
}

export function getWorktreeRepoDir(projectId: string, sessionId: string, worktreeId: string): string {
  return path.join(getWorktreeDir(projectId, sessionId, worktreeId), `checkout-${worktreeId.slice(0, 8)}`);
}

export function getWorktreeMetaPath(projectId: string, sessionId: string, worktreeId: string): string {
  return path.join(getWorktreeDir(projectId, sessionId, worktreeId), "meta.json");
}

export function getWorktreeContextPath(projectId: string, sessionId: string, worktreeId: string): string {
  return path.join(getWorktreeDir(projectId, sessionId, worktreeId), "context.md");
}

export function getAgentContextPath(projectId: string, sessionId: string, worktreeId: string, agentId: string): string {
  return path.join(getWorktreeDir(projectId, sessionId, worktreeId), `context-${agentId}.md`);
}

export function getWorktreeTerminalPath(projectId: string, sessionId: string, worktreeId: string): string {
  return path.join(getWorktreeDir(projectId, sessionId, worktreeId), "terminal.ansi");
}
