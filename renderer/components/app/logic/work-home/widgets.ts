import type { HomeWidgetRef } from "@/components/app/types/work-home/widgets.types";

/** Each widget keeps its app's sources refreshing while Home is open, so Home holds only a few. */
export const MAX_HOME_WIDGETS = 3;

const same = (a: HomeWidgetRef, b: HomeWidgetRef): boolean => a.appId === b.appId && a.panelId === b.panelId;

export function isHomeWidgetPinned(widgets: readonly HomeWidgetRef[], ref: HomeWidgetRef): boolean {
  return widgets.some((widget) => same(widget, ref));
}

export function canPinHomeWidget(widgets: readonly HomeWidgetRef[], ref: HomeWidgetRef): boolean {
  return isHomeWidgetPinned(widgets, ref) || widgets.length < MAX_HOME_WIDGETS;
}

/** Unpins a pinned panel, or pins it after the others when there is room; otherwise leaves the list as it is. */
export function toggleHomeWidget(widgets: readonly HomeWidgetRef[], ref: HomeWidgetRef): HomeWidgetRef[] {
  if (isHomeWidgetPinned(widgets, ref)) return withoutHomeWidget(widgets, ref);
  return canPinHomeWidget(widgets, ref) ? [...widgets, ref] : [...widgets];
}

/** Drops every pin of an app, for when the app is deleted. */
export function withoutAppWidgets(widgets: readonly HomeWidgetRef[], appId: string): HomeWidgetRef[] {
  return widgets.filter((widget) => widget.appId !== appId);
}

export function withoutHomeWidget(widgets: readonly HomeWidgetRef[], ref: HomeWidgetRef): HomeWidgetRef[] {
  return widgets.filter((widget) => !same(widget, ref));
}
