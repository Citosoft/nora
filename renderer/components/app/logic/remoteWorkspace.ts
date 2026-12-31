import type { ProjectSummary } from "@shared/appTypes";
import type { SshWorkspaceLocation } from "@shared/types/workspace.types";

/** The server a direct SSH workspace lives on; null for local projects, which are the only ones that can run threads. */
export function remoteWorkspaceLocation(project: ProjectSummary | null | undefined): SshWorkspaceLocation | null {
  return project?.location?.kind === "ssh" ? project.location : null;
}

/** The project to register with the local execution host, which does not admit SSH workspaces. */
export function threadProjectId(project: ProjectSummary | null | undefined): string | null {
  return project && !remoteWorkspaceLocation(project) ? project.id : null;
}
