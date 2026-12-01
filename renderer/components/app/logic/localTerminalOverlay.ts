import type {
  FloatingTerminalBusyState,
  FloatingTerminalVisibilityState
} from "@/components/app/types/localTerminalOverlay.types";

export const MIN_FLOATING_TERMINAL_HEIGHT = 180;
export const MAX_FLOATING_TERMINAL_HEIGHT = 520;
export const NOTCH_HOVER_OPEN_DELAY_MS = 90;
export const FLOATING_TERMINAL_CLOSE_DELAY_MS = 260;
export const LOCAL_TERMINAL_BUSY_IDLE_MS = 1200;

export function clampFloatingTerminalHeight(height: number): number {
  if (!Number.isFinite(height)) {
    return MIN_FLOATING_TERMINAL_HEIGHT;
  }

  return Math.min(
    MAX_FLOATING_TERMINAL_HEIGHT,
    Math.max(MIN_FLOATING_TERMINAL_HEIGHT, Math.round(height))
  );
}

export function isFloatingTerminalOpen(state: FloatingTerminalVisibilityState): boolean {
  return (
    state.isPinned ||
    state.isHoverOpen ||
    state.isResizing ||
    (state.isFocusedWithin && state.hasInteracted)
  );
}

export function shouldScheduleFloatingTerminalClose(
  state: FloatingTerminalVisibilityState
): boolean {
  return (
    !state.isPinned &&
    !state.isResizing &&
    !(state.isFocusedWithin && state.hasInteracted)
  );
}

export function isFloatingTerminalBusy(state: FloatingTerminalBusyState): boolean {
  if (state.isCreating || state.status === "starting") {
    return true;
  }

  return state.status === "running" && state.hasRecentOutput;
}
