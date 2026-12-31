import assert from "node:assert/strict";
import test from "node:test";
import {
  DEFAULT_ROOT_FONT_SIZE_PX,
  THREAD_CONTENT_MIN_WIDTH_REM,
  THREAD_INSIGHTS_AUTO_HIDE_BREAKPOINT_REM,
  THREAD_INSIGHTS_PANEL_COLUMN_REM
} from "@/components/app/constants/threadInsightsLayout";
import {
  createThreadInsightsVisibilityState,
  isCompactThreadInsightsWidth,
  isThreadInsightsExpanded,
  threadInsightsAutoHideBreakpointPx,
  toggleThreadInsightsVisibility,
  updateThreadInsightsCompact
} from "@/components/app/logic/threadInsightsVisibility";

test("breakpoint derives from thread content + floating panel column and scales with UI font size", () => {
  assert.equal(THREAD_INSIGHTS_AUTO_HIDE_BREAKPOINT_REM, THREAD_CONTENT_MIN_WIDTH_REM + THREAD_INSIGHTS_PANEL_COLUMN_REM);
  assert.equal(threadInsightsAutoHideBreakpointPx(DEFAULT_ROOT_FONT_SIZE_PX), 1000);
  assert.equal(threadInsightsAutoHideBreakpointPx(14), 875);
  assert.equal(threadInsightsAutoHideBreakpointPx(20), 1250);
  assert.equal(threadInsightsAutoHideBreakpointPx(0), 1000);
  assert.equal(threadInsightsAutoHideBreakpointPx(Number.NaN), 1000);

  assert.equal(isCompactThreadInsightsWidth(999, 16), true);
  assert.equal(isCompactThreadInsightsWidth(1000, 16), false);
  assert.equal(isCompactThreadInsightsWidth(1108, 16), false);
  assert.equal(isCompactThreadInsightsWidth(1108, 18), true);
});

test("hides when space tightens and returns when space allows if previously open", () => {
  let state = createThreadInsightsVisibilityState(false);
  assert.equal(isThreadInsightsExpanded(state), true);

  state = updateThreadInsightsCompact(state, true);
  assert.equal(state.compact, true);
  assert.equal(isThreadInsightsExpanded(state), false);

  state = updateThreadInsightsCompact(state, false);
  assert.equal(state.compact, false);
  assert.equal(isThreadInsightsExpanded(state), true);
});

test("preserves a manual dismissal across shrink and widen resizes", () => {
  let state = createThreadInsightsVisibilityState(false);
  state = toggleThreadInsightsVisibility(state);
  assert.equal(isThreadInsightsExpanded(state), false);

  state = updateThreadInsightsCompact(state, true);
  assert.equal(isThreadInsightsExpanded(state), false);

  state = updateThreadInsightsCompact(state, false);
  assert.equal(isThreadInsightsExpanded(state), false);

  // A second resize cycle still respects the manual dismissal.
  state = updateThreadInsightsCompact(state, true);
  state = updateThreadInsightsCompact(state, false);
  assert.equal(isThreadInsightsExpanded(state), false);
});

test("remains accessible on demand while compact without erasing prior wide-window preference", () => {
  // Previously open -> shrinks (auto-hidden) -> opens on demand -> closes peek -> widens -> returns.
  let openBefore = createThreadInsightsVisibilityState(false);
  openBefore = updateThreadInsightsCompact(openBefore, true);
  assert.equal(isThreadInsightsExpanded(openBefore), false);

  openBefore = toggleThreadInsightsVisibility(openBefore);
  assert.equal(isThreadInsightsExpanded(openBefore), true);

  // Resizing further within the compact range keeps the on-demand panel open.
  const sameCompact = updateThreadInsightsCompact(openBefore, true);
  assert.equal(sameCompact, openBefore);
  assert.equal(isThreadInsightsExpanded(sameCompact), true);

  openBefore = toggleThreadInsightsVisibility(openBefore);
  assert.equal(isThreadInsightsExpanded(openBefore), false);

  openBefore = updateThreadInsightsCompact(openBefore, false);
  assert.equal(isThreadInsightsExpanded(openBefore), true);

  // Manually dismissed -> shrinks -> peeks on demand -> closes peek -> widens -> stays dismissed.
  let dismissedBefore = toggleThreadInsightsVisibility(createThreadInsightsVisibilityState(false));
  dismissedBefore = updateThreadInsightsCompact(dismissedBefore, true);
  dismissedBefore = toggleThreadInsightsVisibility(dismissedBefore);
  assert.equal(isThreadInsightsExpanded(dismissedBefore), true);
  dismissedBefore = toggleThreadInsightsVisibility(dismissedBefore);
  assert.equal(isThreadInsightsExpanded(dismissedBefore), false);
  dismissedBefore = updateThreadInsightsCompact(dismissedBefore, false);
  assert.equal(isThreadInsightsExpanded(dismissedBefore), false);
});

test("widening while actively expanded on demand keeps the panel open", () => {
  let state = toggleThreadInsightsVisibility(createThreadInsightsVisibilityState(false));
  state = updateThreadInsightsCompact(state, true);
  state = toggleThreadInsightsVisibility(state);
  assert.equal(isThreadInsightsExpanded(state), true);

  state = updateThreadInsightsCompact(state, false);
  assert.equal(isThreadInsightsExpanded(state), true);

  // Subsequent shrink auto-hides it again because it is now open.
  state = updateThreadInsightsCompact(state, true);
  assert.equal(isThreadInsightsExpanded(state), false);
});

test("starts auto-hidden when mounted in a narrow container and opens once space allows", () => {
  let state = createThreadInsightsVisibilityState(true);
  assert.equal(isThreadInsightsExpanded(state), false);

  state = updateThreadInsightsCompact(state, false);
  assert.equal(isThreadInsightsExpanded(state), true);
});
