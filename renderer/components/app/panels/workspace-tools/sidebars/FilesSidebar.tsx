import { useMemo } from "react";
import { useOptionalWorkspaceFiles } from "@/components/app/context/workspaceFilesContext";
import { useCanonicalAppSnapshot } from "@/components/app/hooks/useAppDomainState";
import { useWorkspaceNavigation } from "@/components/app/hooks/useWorkspaceNavigation";
import { WorkspaceFileTree } from "@/components/app/panels/files/WorkspaceFileTree";
import type { FilesSidebarProps } from "@/components/app/types/toolSidebars.types";

/** Files mode in the main sidebar: the workspace file tree; opening a file shows it in the Files center. */
export function FilesSidebar({ collapsed }: FilesSidebarProps) {
  const workspaceFiles = useOptionalWorkspaceFiles();
  const projectId = useCanonicalAppSnapshot()?.project?.id ?? null;
  const { openTool } = useWorkspaceNavigation();
  const files = useMemo(() => {
    if (!workspaceFiles) return null;
    const baseOpenFile = workspaceFiles.files.onOpenFile;
    return {
      ...workspaceFiles.files,
      onOpenFile: (...args: Parameters<typeof baseOpenFile>) => {
        if (projectId) openTool(projectId, "files");
        baseOpenFile(...args);
      }
    };
  }, [openTool, projectId, workspaceFiles]);
  if (collapsed || !workspaceFiles || !files) return <div className="min-h-0 flex-1" />;
  return (
    <nav aria-label="Workspace files" className="flex min-h-0 w-full flex-1 flex-col overflow-hidden">
      <WorkspaceFileTree files={files} activePath={workspaceFiles.activePath} searchEnabled />
    </nav>
  );
}
