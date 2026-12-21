import { Bot, LayoutGrid, MessageSquare, NotebookPen, Repeat2, Zap } from "lucide-react";
import type { QuickSearchGroup } from "@/components/app/types/quick-search/quickSearch.types";
import type { WorkQuickSearchGroupId } from "@/components/app/types/quick-search/workQuickSearch.types";

/** The Work palette's groups, in display order; "do" holds what typed text can start and always leads. */
export const WORK_QUICK_SEARCH_GROUPS: readonly (QuickSearchGroup & { id: WorkQuickSearchGroupId })[] = [
  { id: "do", label: "Do", icon: Zap },
  { id: "threads", label: "Conversations", icon: MessageSquare },
  { id: "bots", label: "Bots", icon: Bot },
  { id: "apps", label: "Apps", icon: LayoutGrid },
  { id: "automations", label: "Automations", icon: Repeat2 },
  { id: "documents", label: "Documents", icon: NotebookPen }
];
