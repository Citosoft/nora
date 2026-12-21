import type { ProjectSummary, SessionRecord, WorktreeRecord } from "@shared/appTypes";

export const timestamp = "2026-10-08T00:00:00.000Z";

export function createProject(versionControl: ProjectSummary["versionControl"]): ProjectSummary {
  return {
    id: "project-1",
    name: "Project",
    rootPath: "/plain/project",
    gitCommonDir: versionControl === "git" ? "/plain/project/.git" : "",
    versionControl,
    location: { kind: "local" },
    baseBranch: versionControl === "git" ? "main" : "",
    framework: null,
    platform: "darwin",
    createdAt: timestamp,
    updatedAt: timestamp,
    lastOpenedAt: timestamp
  };
}

export const session: SessionRecord = {
  id: "session-1",
  projectId: "project-1",
  name: "Session",
  status: "active",
  createdAt: timestamp,
  updatedAt: timestamp,
  lastUsedAt: timestamp,
  focusedWorktreeId: null
};

export const rootWorktree: WorktreeRecord = {
  id: "root-worktree",
  projectId: "project-1",
  sessionId: "session-1",
  path: "/plain/project",
  location: { kind: "local" },
  branch: "",
  createdFromRef: "ROOT",
  createdAt: timestamp,
  updatedAt: timestamp,
  lastUsedAt: timestamp,
  status: "ready",
  readerAgentIds: [],
  terminalSessionIds: [],
  scripts: []
};
