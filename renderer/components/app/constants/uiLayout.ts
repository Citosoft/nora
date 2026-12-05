/** Default and bounds for workbench sidebars (workspace tree, changes panel). */

export const COLLAPSED_SIDEBAR_WIDTH = 52;
/** The Threads/Bots mode strip on the sidebar's outer edge; it stays visible when the sidebar collapses. */
export const SIDEBAR_MODE_STRIP_WIDTH = 52;

/** How long a sidebar takes to slide open or shut; the grid's CSS transition reads this inline. */
export const SIDEBAR_SLIDE_DURATION_MS = 240;

export const DEFAULT_WORKSPACE_SIDEBAR_WIDTH = 320;
export const DEFAULT_CHANGES_SIDEBAR_WIDTH = 440;

export const MIN_WORKSPACE_SIDEBAR_WIDTH = 240;
export const MAX_WORKSPACE_SIDEBAR_WIDTH = 640;

export const MIN_CHANGES_SIDEBAR_WIDTH = 280;
export const MAX_CHANGES_SIDEBAR_WIDTH = 760;

export const WORKSPACE_SIDEBAR_AUTO_COLLAPSE_WIDTH = MIN_WORKSPACE_SIDEBAR_WIDTH;
export const CHANGES_SIDEBAR_AUTO_COLLAPSE_WIDTH = MIN_CHANGES_SIDEBAR_WIDTH;

export const clampSidebarWidth = (value: number, min: number, max: number): number =>
  Math.max(min, Math.min(max, Math.round(value)));
