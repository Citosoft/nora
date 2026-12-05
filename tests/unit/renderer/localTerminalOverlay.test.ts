import assert from "node:assert/strict";
import test from "node:test";
import {
  clampFloatingTerminalWidth,
  DEFAULT_FLOATING_TERMINAL_WIDTH,
  isFloatingTerminalBusy,
  isFloatingTerminalOpen,
  MAX_FLOATING_TERMINAL_WIDTH,
  MIN_FLOATING_TERMINAL_WIDTH,
  shouldScheduleFloatingTerminalClose
} from "@/components/app/logic/localTerminalOverlay";

test("clampFloatingTerminalWidth clamps and rounds within bounds", () => {
  assert.equal(clampFloatingTerminalWidth(180), MIN_FLOATING_TERMINAL_WIDTH);
  assert.equal(clampFloatingTerminalWidth(559.6), DEFAULT_FLOATING_TERMINAL_WIDTH);
  assert.equal(clampFloatingTerminalWidth(1400), MAX_FLOATING_TERMINAL_WIDTH);
  assert.equal(clampFloatingTerminalWidth(Number.NaN), MIN_FLOATING_TERMINAL_WIDTH);
});

test("isFloatingTerminalOpen stays closed when collapsed, idle, and unhovered", () => {
  assert.equal(
    isFloatingTerminalOpen({
      isPinned: false,
      isHoverOpen: false,
      isFocusedWithin: false,
      hasInteracted: false,
      isResizing: false
    }),
    false
  );
});

test("isFloatingTerminalOpen opens on pin, hover, resize, or active interaction focus", () => {
  assert.equal(
    isFloatingTerminalOpen({
      isPinned: true,
      isHoverOpen: false,
      isFocusedWithin: false,
      hasInteracted: false,
      isResizing: false
    }),
    true
  );

  assert.equal(
    isFloatingTerminalOpen({
      isPinned: false,
      isHoverOpen: true,
      isFocusedWithin: false,
      hasInteracted: false,
      isResizing: false
    }),
    true
  );

  assert.equal(
    isFloatingTerminalOpen({
      isPinned: false,
      isHoverOpen: false,
      isFocusedWithin: false,
      hasInteracted: false,
      isResizing: true
    }),
    true
  );

  // Initial autofocus without user interaction should not trap the peek panel open.
  assert.equal(
    isFloatingTerminalOpen({
      isPinned: false,
      isHoverOpen: false,
      isFocusedWithin: true,
      hasInteracted: false,
      isResizing: false
    }),
    false
  );

  assert.equal(
    isFloatingTerminalOpen({
      isPinned: false,
      isHoverOpen: false,
      isFocusedWithin: true,
      hasInteracted: true,
      isResizing: false
    }),
    true
  );
});

test("shouldScheduleFloatingTerminalClose allows auto-hide only when unpinned and not busy", () => {
  assert.equal(
    shouldScheduleFloatingTerminalClose({
      isPinned: false,
      isHoverOpen: true,
      isFocusedWithin: false,
      hasInteracted: false,
      isResizing: false
    }),
    true
  );

  assert.equal(
    shouldScheduleFloatingTerminalClose({
      isPinned: true,
      isHoverOpen: true,
      isFocusedWithin: false,
      hasInteracted: false,
      isResizing: false
    }),
    false
  );

  assert.equal(
    shouldScheduleFloatingTerminalClose({
      isPinned: false,
      isHoverOpen: true,
      isFocusedWithin: true,
      hasInteracted: true,
      isResizing: false
    }),
    false
  );

  assert.equal(
    shouldScheduleFloatingTerminalClose({
      isPinned: false,
      isHoverOpen: true,
      isFocusedWithin: false,
      hasInteracted: false,
      isResizing: true
    }),
    false
  );
});

test("isFloatingTerminalBusy reports busy when creating, starting, or actively outputting", () => {
  assert.equal(
    isFloatingTerminalBusy({ isCreating: true, status: null, hasRecentOutput: false }),
    true
  );
  assert.equal(
    isFloatingTerminalBusy({ isCreating: false, status: "starting", hasRecentOutput: false }),
    true
  );
  assert.equal(
    isFloatingTerminalBusy({ isCreating: false, status: "running", hasRecentOutput: true }),
    true
  );
  assert.equal(
    isFloatingTerminalBusy({ isCreating: false, status: "running", hasRecentOutput: false }),
    false
  );
  assert.equal(
    isFloatingTerminalBusy({ isCreating: false, status: "stopped", hasRecentOutput: true }),
    false
  );
});
