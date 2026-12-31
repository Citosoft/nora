import type { ResolvedWindowCornerStyle } from "@/components/app/types/windowChrome.types";
import type { WindowState } from "@shared/ipc/types/systemGateway.types";

type WindowCornerInputs = Pick<WindowState, "cornerMode" | "isMaximized" | "isFullScreen">;

export function resolveWindowCornerStyle(state: WindowCornerInputs): ResolvedWindowCornerStyle {
  if (state.isMaximized || state.isFullScreen || state.cornerMode === "none") {
    return "square";
  }
  return state.cornerMode;
}

export function isRestoredRoundedWindow(state: WindowCornerInputs): boolean {
  return resolveWindowCornerStyle(state) !== "square";
}

export function applyWindowCornerStyle(
  state: WindowCornerInputs,
  root: HTMLElement | null = typeof document !== "undefined" ? document.documentElement : null
): ResolvedWindowCornerStyle {
  const style = resolveWindowCornerStyle(state);
  if (root) {
    root.dataset.windowCorners = style;
  }
  return style;
}
