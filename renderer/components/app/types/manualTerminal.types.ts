import type { TerminalSession } from "@shared/appTypes";
import type { TerminalSplitDirection } from "@/components/app/types/terminalSplitTree.types";

export interface ManualTerminalProps {
  terminal: TerminalSession;
  onSplit?: (direction: TerminalSplitDirection) => void;
  onClosePane?: () => void;
  isActivePane?: boolean;
  onFocusPane?: () => void;
}
