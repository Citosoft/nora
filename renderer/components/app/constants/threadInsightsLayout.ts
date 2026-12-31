/**
 * Layout constants for the floating Thread details panel and its auto-hide breakpoint.
 *
 * Breakpoint derivation from the horizontal space needed for the thread and its controls:
 * - Floating panel column (`20rem`): `w-72` (18rem) panel + `1rem` right inset + `1rem` gap.
 * - Thread and controls minimum width (`42.5rem`, 680px at the default 16px UI font size):
 *   - Composer controls row: model + permissions + reasoning + usage (~26.75rem)
 *     + context + side chat + voice + send + gaps (~11.25rem)
 *     + composer horizontal padding/border (~4.625rem) ≈ 42.6rem.
 *   - Transcript column: `pl-10` (2.5rem) + comfortable 40rem reading/diff measure = 42.5rem.
 * - Combined breakpoint: `62.5rem` (1000px at 16px root font size; scales with `--app-ui-font-size`).
 *
 * Keep `renderer/styles.css` `@container (min-width: 62.5rem)` aligned with
 * `THREAD_INSIGHTS_AUTO_HIDE_BREAKPOINT_REM`.
 */
export const THREAD_INSIGHTS_PANEL_COLUMN_REM = 20;
export const THREAD_CONTENT_MIN_WIDTH_REM = 42.5;
export const THREAD_INSIGHTS_AUTO_HIDE_BREAKPOINT_REM =
  THREAD_CONTENT_MIN_WIDTH_REM + THREAD_INSIGHTS_PANEL_COLUMN_REM;
export const DEFAULT_ROOT_FONT_SIZE_PX = 16;
