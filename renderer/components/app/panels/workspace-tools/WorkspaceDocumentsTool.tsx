import type { WorkspaceSurfaceProps } from "@/components/app/types/workspaceToolSurfaces.types";
import { WorkspaceEditor } from "./WorkspaceEditor";

export function WorkspaceDocumentsTool({ workspace, active }: WorkspaceSurfaceProps) {
  return (
    <div className="flex h-full min-h-0 min-w-0 flex-col">
      <WorkspaceEditor projectId={workspace.project.id} active={active} />
    </div>
  );
}
