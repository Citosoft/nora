import { useMemo } from "react";
import { useWorkspaceNavigation } from "./useWorkspaceNavigation";
import { canPinHomeWidget, isHomeWidgetPinned, toggleHomeWidget } from "@/components/app/logic/work-home/widgets";
import type { AppHomePins } from "@/components/app/types/work-home/widgets.types";

/** Which of one app's panels are pinned to Home, backed by the saved navigation preferences. */
export function useAppHomePins(appId: string): AppHomePins {
  const { preferences, setPreferences } = useWorkspaceNavigation();
  const widgets = preferences.homeWidgets;
  return useMemo<AppHomePins>(() => ({
    isPinned: (panelId) => isHomeWidgetPinned(widgets, { appId, panelId }),
    canPin: (panelId) => canPinHomeWidget(widgets, { appId, panelId }),
    toggle: (panelId) => setPreferences((current) => ({ ...current, homeWidgets: toggleHomeWidget(current.homeWidgets, { appId, panelId }) }))
  }), [widgets, appId, setPreferences]);
}
