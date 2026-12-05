/**
 * Minimum inset (px) left of the title-bar content divider required to host the leading
 * tab-strip control (e.g. the ~48px mode switcher plus right padding) without crowding the
 * window/menu controls on the left.
 */
export const MIN_TITLE_BAR_LEADING_SLOT_INSET = 64;

/**
 * Offset from the start of the title bar's middle region to the content column's left edge.
 * Zero when the column starts under the title bar's own controls, such as with the sidebar collapsed.
 */
export function resolveTitleBarContentInset(contentLeft: number, regionLeft: number): number {
  return Math.max(0, Math.round(contentLeft - regionLeft));
}

/**
 * Whether there is enough room left of the content divider in the title bar to dock the
 * leading tab-strip control there instead of rendering it inline before the tabs.
 */
export function canShowTitleBarLeadingSlot(contentInset: number): boolean {
  return contentInset >= MIN_TITLE_BAR_LEADING_SLOT_INSET;
}
