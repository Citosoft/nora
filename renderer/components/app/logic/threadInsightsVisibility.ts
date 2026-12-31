import {
  DEFAULT_ROOT_FONT_SIZE_PX,
  THREAD_INSIGHTS_AUTO_HIDE_BREAKPOINT_REM
} from "@/components/app/constants/threadInsightsLayout";
import type { ThreadInsightsVisibilityState } from "@/components/app/types/threadInsights.types";

/** Pixel width below which the floating Thread details panel auto-hides for the given root font size. */
export function threadInsightsAutoHideBreakpointPx(rootFontSizePx: number = DEFAULT_ROOT_FONT_SIZE_PX): number {
  const safeFontSize = Number.isFinite(rootFontSizePx) && rootFontSizePx > 0 ? rootFontSizePx : DEFAULT_ROOT_FONT_SIZE_PX;
  return THREAD_INSIGHTS_AUTO_HIDE_BREAKPOINT_REM * safeFontSize;
}

/** Returns true when the conversation container lacks room for the docked floating panel beside the thread. */
export function isCompactThreadInsightsWidth(
  containerWidthPx: number,
  rootFontSizePx: number = DEFAULT_ROOT_FONT_SIZE_PX
): boolean {
  return containerWidthPx < threadInsightsAutoHideBreakpointPx(rootFontSizePx);
}

export function createThreadInsightsVisibilityState(compact: boolean): ThreadInsightsVisibilityState {
  return {
    preferredOpen: true,
    compact,
    openWhileCompact: false
  };
}

export function isThreadInsightsExpanded(state: ThreadInsightsVisibilityState): boolean {
  return state.compact ? state.openWhileCompact : state.preferredOpen;
}

/**
 * Toggles the floating panel:
 * - When roomy, updates the user's persistent open/dismissed preference.
 * - When compact, opens or closes the on-demand overlay without erasing a prior preference.
 */
export function toggleThreadInsightsVisibility(state: ThreadInsightsVisibilityState): ThreadInsightsVisibilityState {
  if (state.compact) {
    return {
      ...state,
      openWhileCompact: !state.openWhileCompact
    };
  }
  return {
    ...state,
    preferredOpen: !state.preferredOpen
  };
}

/**
 * Applies a container compact-mode transition:
 * - Entering compact mode auto-hides the panel while remembering `preferredOpen`.
 * - Leaving compact mode restores the panel if it was previously open (or opened on demand),
 *   while preserving a manual dismissal across resizes.
 */
export function updateThreadInsightsCompact(
  state: ThreadInsightsVisibilityState,
  compact: boolean
): ThreadInsightsVisibilityState {
  if (state.compact === compact) {
    return state;
  }
  if (compact) {
    return {
      preferredOpen: state.preferredOpen,
      compact: true,
      openWhileCompact: false
    };
  }
  return {
    preferredOpen: state.openWhileCompact ? true : state.preferredOpen,
    compact: false,
    openWhileCompact: false
  };
}
