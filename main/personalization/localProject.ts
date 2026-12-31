import { ExecutionCommandError } from "@main/execution/errors";
import type { ProjectSummary } from "@shared/appTypes";
import type { LocalProject } from "@main/types/personalization/runtime.types";

/** Finds a project the local execution host can run threads in, saying why when it is an SSH workspace. */
export function resolveLocalProject(projects: readonly ProjectSummary[], id: string): LocalProject | null {
  const project = projects.find((entry) => entry.id === id);
  if (!project) return null;
  if (project.location?.kind === "ssh") {
    throw new ExecutionCommandError("unavailable",
      `Threads run on this computer, so they are not available in “${project.name}” on ${project.location.host}. Open a terminal to work on the server.`);
  }
  return { path: project.rootPath, name: project.name };
}
