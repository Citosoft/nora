import { Bot, FileStack, FileText, ListTodo, StickyNote, Terminal } from "lucide-react";
import type { QuickSearchGroup } from "@/components/app/types/quick-search/quickSearch.types";
import type { WorkspaceQuickSearchGroupId } from "@/components/app/types/titlebarWorkspaceSearch.types";

/** The developer workspace's groups, in display order. */
export const WORKSPACE_QUICK_SEARCH_GROUPS: readonly (QuickSearchGroup & { id: WorkspaceQuickSearchGroupId })[] = [
  { id: "agents", label: "Agents", icon: Bot },
  { id: "terminals", label: "Terminals", icon: Terminal },
  { id: "tasks", label: "Tasks", icon: ListTodo },
  { id: "specs", label: "Specs", icon: FileStack },
  { id: "notes", label: "Notes", icon: StickyNote },
  { id: "files", label: "Files", icon: FileText }
];
