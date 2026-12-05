import { CircleDot, FolderKanban, FolderTree, GitBranch, GitPullRequest, Globe, LibraryBig, NotebookPen, Repeat2, TerminalSquare } from "lucide-react";
import type { WorkspaceToolItem } from "@/components/app/types/workspaceNavigation.types";

export const WORKSPACE_TOOLS: readonly WorkspaceToolItem[] = [
  { id: "worktrees", label: "Worktrees", icon: GitBranch },
  { id: "merge-requests", label: "MRs", icon: GitPullRequest },
  { id: "issues", label: "Issues", icon: CircleDot },
  { id: "files", label: "Files", icon: FolderTree },
  { id: "documents", label: "Documents", icon: NotebookPen },
  { id: "library", label: "Library", icon: LibraryBig },
  { id: "tasks", label: "Tasks", icon: FolderKanban },
  { id: "terminals", label: "Terminal", icon: TerminalSquare },
  { id: "browser", label: "Browser", icon: Globe },
  { id: "workflows", label: "Workflows", icon: Repeat2 }
];
