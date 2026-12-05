import { useOptionalWorkspaceFiles } from "@/components/app/context/workspaceFilesContext";
import { WorkspaceFileTree } from "@/components/app/panels/files/WorkspaceFileTree";
import type { FilesSidebarProps } from "@/components/app/types/toolSidebars.types";

/** Files mode in the main sidebar: the workspace file tree; opening a file shows it in the Files center. */
export function FilesSidebar({ collapsed }: FilesSidebarProps) {
  const workspaceFiles = useOptionalWorkspaceFiles();
  if (collapsed || !workspaceFiles) return <div className="min-h-0 flex-1" />;
  return (
    <nav aria-label="Workspace files" className="flex min-h-0 w-full flex-1 flex-col overflow-hidden">
      <WorkspaceFileTree files={workspaceFiles.files} activePath={workspaceFiles.activePath} searchEnabled />
    </nav>
  );
}
