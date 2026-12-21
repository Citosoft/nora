import { Search } from "lucide-react";
import { useCallback } from "react";
import { useQuickSearch } from "@/components/app/hooks/useQuickSearch";
import { useWorkspaceNavigation } from "@/components/app/hooks/useWorkspaceNavigation";
import { WORKSPACE_QUICK_SEARCH_GROUPS } from "@/components/app/constants/workspaceQuickSearchGroups";
import { buildWorkspaceQuickSearchRows } from "@/components/app/logic/workspaceQuickSearchModel";
import { updateWorkspaceView } from "@/components/app/logic/workspace-navigation/viewState";
import { QuickSearchPalette } from "@/components/app/panels/quick-search/QuickSearchPalette";
import { cn } from "@/lib/utils";
import type { QuickSearchLabels } from "@/components/app/types/quick-search/quickSearch.types";
import type { TitleBarWorkspaceQuickSearchProps, WorkspaceQuickSearchPick } from "@/components/app/types/titlebarWorkspaceSearch.types";

const LABELS: QuickSearchLabels = {
  dialog: "Project search",
  placeholder: "Search agents, terminals, tasks, specs, notes, files…",
  noMatches: "No matches in this project.",
  nothingYet: "Nothing to show yet for this project."
};

/** The developer workspace's quick search: a title bar button and the palette over agents, terminals, tasks, specs, notes and files. */
export const TitleBarWorkspaceQuickSearch = ({ source, openRequestId, resolvedTheme, openShortcutLabel, onPick, iconToneClass }: TitleBarWorkspaceQuickSearchProps) => {
  const { openTool, setPreferences } = useWorkspaceNavigation();
  const buildRows = useCallback(() => buildWorkspaceQuickSearchRows(source), [source]);
  const pick = useCallback((target: WorkspaceQuickSearchPick) => {
    if (target.kind === "task") {
      setPreferences((current) => updateWorkspaceView(current, target.projectId, { taskPath: target.path }));
      openTool(target.projectId, "tasks");
    }
    onPick(target);
  }, [onPick, openTool, setPreferences]);
  const search = useQuickSearch<WorkspaceQuickSearchPick>({ groups: WORKSPACE_QUICK_SEARCH_GROUPS, buildRows, openRequestId, onPick: pick });
  const label = openShortcutLabel ? `Search project (${openShortcutLabel})` : "Search project";
  return <>
    <button type="button" onClick={() => search.setOpen(true)} aria-label={label} title={label} aria-expanded={search.open} aria-haspopup="dialog"
      className={cn("grid h-8 w-10 shrink-0 place-items-center rounded-md transition hover:bg-accent/60 hover:text-foreground", iconToneClass)}>
      <Search className="size-3.5" aria-hidden />
    </button>
    <QuickSearchPalette search={search} labels={LABELS} resolvedTheme={resolvedTheme} />
  </>;
};
