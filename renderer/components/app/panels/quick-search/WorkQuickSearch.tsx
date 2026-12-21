import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useCanonicalAppSnapshot } from "@/components/app/hooks/useAppDomainState";
import { useApps } from "@/components/app/hooks/useApps";
import { useBotsHome } from "@/components/app/hooks/useBotsHome";
import { useQuickSearch } from "@/components/app/hooks/useQuickSearch";
import { useThreadCenterPorts } from "@/components/app/hooks/useThreadCenterPorts";
import { useWorkActions } from "@/components/app/hooks/useWorkActions";
import { useWorkspaceLoops } from "@/components/app/hooks/useWorkspaceLoops";
import { WORK_QUICK_SEARCH_GROUPS } from "@/components/app/constants/workQuickSearchGroups";
import { buildThreadNavigation } from "@/components/app/logic/thread-workspace/navigation";
import { buildWorkQuickSearchRows, workQuickSearchLeadingRows } from "@/components/app/logic/quick-search/workQuickSearch";
import { findWorkspaceProject } from "@/components/app/logic/work-home/project";
import { buildWorkspaceGroups } from "@/components/app/logic/workspaceGroups";
import { QuickSearchPalette } from "./QuickSearchPalette";
import type { QuickSearchLabels } from "@/components/app/types/quick-search/quickSearch.types";
import type { WorkQuickSearchPick } from "@/components/app/types/quick-search/workQuickSearch.types";
import type { TitleBarWorkspaceQuickSearchConfig } from "@/components/app/types/titlebarWorkspaceSearch.types";

const LABELS: QuickSearchLabels = {
  dialog: "Search Nora",
  placeholder: "Search conversations, bots, apps, automations and documents, or ask Nora…",
  noMatches: "Nothing matches. Press Enter to ask Nora instead.",
  nothingYet: "Nothing to show yet."
};

function WorkQuickSearchPalette({ config, workspaceId, projectId }: { config: TitleBarWorkspaceQuickSearchConfig; workspaceId: string; projectId: string }) {
  const { state } = useThreadCenterPorts();
  const loops = useWorkspaceLoops(projectId);
  const bots = useBotsHome();
  const { apps } = useApps();
  const actions = useWorkActions(workspaceId, projectId);
  const { onPick: openNote, openRequestId, resolvedTheme, source } = config;
  const context = useMemo(() => ({ bots: bots.items, definitions: loops.definitions }), [bots.items, loops.definitions]);
  const buildRows = useCallback(() => buildWorkQuickSearchRows({
    threads: [...buildThreadNavigation(state, null, "all"), ...buildThreadNavigation(state, null, "settled")], bots: bots.items, apps: apps ?? [], automations: loops.definitions, notes: source.notes
  }), [state, bots.items, apps, loops.definitions, source.notes]);
  const leadingRows = useCallback((query: string) => workQuickSearchLeadingRows(query, context), [context]);
  const onPick = useCallback((pick: WorkQuickSearchPick) => {
    switch (pick.kind) {
      case "ask": actions.ask(pick.text); break;
      case "bot": actions.askBot(pick.botId, pick.text); break;
      case "thread": actions.openThread(pick.row); break;
      case "app": actions.openApp(pick.appId); break;
      case "automation": actions.runAutomation(pick.definitionId); break;
      case "note": openNote({ kind: "note", projectId: pick.projectId, path: pick.path }); break;
    }
  }, [actions, openNote]);
  const search = useQuickSearch<WorkQuickSearchPick>({ groups: WORK_QUICK_SEARCH_GROUPS, buildRows, leadingRows, openRequestId, onPick });
  return <QuickSearchPalette search={search} labels={LABELS} resolvedTheme={resolvedTheme} />;
}

/**
 * The palette for the Work experience, opened by the same shortcut as the developer quick search. It stays unmounted until
 * the first request, so its data hooks cost nothing until someone uses it.
 */
export function WorkQuickSearch({ config }: { config: TitleBarWorkspaceQuickSearchConfig }) {
  const initialRequestId = useRef(config.openRequestId);
  const [armed, setArmed] = useState(false);
  useEffect(() => { if (config.openRequestId !== initialRequestId.current) setArmed(true); }, [config.openRequestId]);
  const { state } = useThreadCenterPorts();
  const snapshot = useCanonicalAppSnapshot();
  const workspace = state.boot.workspaces.find((entry) => entry.id === state.layout.focusedWorkspaceId) ?? null;
  const project = useMemo(() => workspace && armed ? findWorkspaceProject(buildWorkspaceGroups(snapshot, new Set()), workspace) : null, [workspace, snapshot, armed]);
  return armed && workspace && project ? <WorkQuickSearchPalette config={config} workspaceId={workspace.id} projectId={project.project.id} /> : null;
}
