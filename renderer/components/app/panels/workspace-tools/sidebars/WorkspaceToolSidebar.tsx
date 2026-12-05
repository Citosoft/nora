import { DocumentsSidebar } from "@/components/app/panels/documents/DocumentsSidebar";
import type { WorkspaceToolSidebarProps } from "@/components/app/types/toolSidebars.types";
import { BrowserSidebar } from "./BrowserSidebar";
import { FilesSidebar } from "./FilesSidebar";
import { ForgeItemsSidebar } from "./ForgeItemsSidebar";
import { LibrarySidebar } from "./LibrarySidebar";
import { TasksSidebar } from "./TasksSidebar";
import { TerminalsSidebar } from "./TerminalsSidebar";
import { WorkflowsSidebar } from "./WorkflowsSidebar";
import { WorktreesSidebar } from "./WorktreesSidebar";

/** Renders the main-sidebar body for whichever workspace tool is active in the sidebar rail. */
export function WorkspaceToolSidebar({ tool, workspace, query, collapsed }: WorkspaceToolSidebarProps) {
  switch (tool) {
    case "files":
      return <FilesSidebar collapsed={collapsed} />;
    case "documents":
      return <DocumentsSidebar projectId={workspace.project.id} query={query} collapsed={collapsed} />;
    case "terminals":
      return <TerminalsSidebar workspace={workspace} query={query} collapsed={collapsed} />;
    case "browser":
      return <BrowserSidebar workspace={workspace} query={query} collapsed={collapsed} />;
    case "merge-requests":
      return <ForgeItemsSidebar workspace={workspace} kind="pull_request" query={query} collapsed={collapsed} />;
    case "issues":
      return <ForgeItemsSidebar workspace={workspace} kind="issue" query={query} collapsed={collapsed} />;
    case "worktrees":
      return <WorktreesSidebar workspace={workspace} query={query} collapsed={collapsed} />;
    case "tasks":
      return <TasksSidebar projectId={workspace.project.id} query={query} collapsed={collapsed} />;
    case "workflows":
      return <WorkflowsSidebar projectId={workspace.project.id} query={query} collapsed={collapsed} />;
    case "library":
      return <LibrarySidebar projectId={workspace.project.id} collapsed={collapsed} />;
  }
}
