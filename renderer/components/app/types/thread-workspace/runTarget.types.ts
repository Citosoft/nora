import type { WorkspaceScriptLauncher, WorktreeTarget } from "@shared/appTypes";

export interface ThreadRunTarget {
  projectId: string;
  script: WorkspaceScriptLauncher;
  /** The checkout the script runs in. */
  target: WorktreeTarget;
}
