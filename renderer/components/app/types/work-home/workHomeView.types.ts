import type { NativeWorkspace } from "@shared/types/personalization/workspaces.types";
import type { WorkspaceHomeProps } from "../workspace-home/home.types";

export interface WorkHomeBodyProps {
  home: WorkspaceHomeProps;
  workspace: NativeWorkspace;
  /** The project that holds the workspace's workflows. */
  projectId: string;
}
