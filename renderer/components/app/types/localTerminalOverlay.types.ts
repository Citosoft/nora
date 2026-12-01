import type { TerminalStatus } from "@shared/appTypes";

export type FloatingTerminalVisibilityState = {
  isPinned: boolean;
  isHoverOpen: boolean;
  isFocusedWithin: boolean;
  hasInteracted: boolean;
  isResizing: boolean;
};

export type FloatingTerminalBusyState = {
  isCreating: boolean;
  status: TerminalStatus | null;
  hasRecentOutput: boolean;
};
