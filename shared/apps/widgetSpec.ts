import type { AppUiSpec } from "@shared/types/apps/apps.types";
import { appElementSubtree, appPanelLocations } from "./panelLayout";

/** A panel an app can show on Home: a card in a static Grid or Stack, found by its element id. */
export interface AppWidgetPanel { id: string; title: string; }

function panelTitle(ui: AppUiSpec, id: string): string {
  const title = ui.elements[id]?.props?.title;
  return typeof title === "string" && title.trim() ? title.trim() : "Untitled panel";
}

/** The panels of an app that can be pinned to Home: the cards the layout editor can move. A repeated card stays whole, repeating as it does in the app. */
export function appWidgetPanels(ui: AppUiSpec): AppWidgetPanel[] {
  return [...appPanelLocations(ui).keys()].map((id) => ({ id, title: panelTitle(ui, id) }));
}

/**
 * The app's UI cut down to one panel and what it contains, so it can render on its own. Its data, actions and state
 * stay with the app; null when the panel no longer exists or cannot stand alone (for example after the app was rebuilt).
 */
export function appWidgetUi<T extends AppUiSpec>(ui: T, panelId: string): T | null {
  if (!appPanelLocations(ui).has(panelId)) return null;
  const keep = appElementSubtree(ui, panelId);
  return { ...ui, root: panelId, elements: Object.fromEntries(Object.entries(ui.elements).filter(([id]) => keep.has(id))) };
}
