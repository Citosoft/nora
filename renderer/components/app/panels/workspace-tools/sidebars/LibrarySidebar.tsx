import { CalendarDays, Layers, MessagesSquare } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { useWorkspaceNavigation } from "@/components/app/hooks/useWorkspaceNavigation";
import { useWorkspaceView } from "@/components/app/hooks/useWorkspaceView";
import type { LibraryGrouping } from "@/components/app/types/library.types";
import type { LibrarySidebarProps } from "@/components/app/types/toolSidebars.types";

const GROUPINGS: readonly { value: LibraryGrouping; label: string; icon: LucideIcon }[] = [
  { value: "date", label: "By date", icon: CalendarDays },
  { value: "thread", label: "By thread", icon: MessagesSquare },
  { value: "type", label: "By type", icon: Layers }
];

/** Library mode in the main sidebar: switch how workspace outputs are grouped. */
export function LibrarySidebar({ projectId, collapsed }: LibrarySidebarProps) {
  const { openTool } = useWorkspaceNavigation();
  const { view, updateView } = useWorkspaceView(projectId);

  if (collapsed) return <div className="min-h-0 flex-1" />;

  return (
    <nav aria-label="Library views" className="min-h-0 w-full flex-1 overflow-y-auto px-3 pb-2">
      <h3 className="px-2 pb-1 text-[10px] font-medium text-muted-foreground">Group outputs</h3>
      <ul className="space-y-0.5">
        {GROUPINGS.map(({ value, label, icon: Icon }) => {
          const active = view.libraryGrouping === value;
          return (
            <li key={value}>
              <button
                type="button"
                aria-current={active ? "page" : undefined}
                onClick={() => {
                  updateView({ libraryGrouping: value });
                  openTool(projectId, "library");
                }}
                className={`flex h-8 w-full items-center gap-2 rounded-md px-2 text-left text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${active ? "bg-secondary text-foreground" : "text-muted-foreground hover:bg-muted/50"}`}
              >
                <Icon className="size-4 shrink-0" aria-hidden="true" />
                <span className="min-w-0 flex-1 truncate">{label}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
