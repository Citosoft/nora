import type { ApprovalRequest, RuntimeRequest } from "@shared/types/conversation/contracts.types";
import type { CommandRunner } from "./pendingCommand.types";
import type { CapabilityGate } from "@shared/types/remote-access/client/runtimeSession.types";

export type ApprovalOption = ApprovalRequest["options"][number];

export interface ApprovalLayout {
  pair: { allow: ApprovalOption; decline: ApprovalOption } | null;
  others: ApprovalOption[];
}

export interface ApprovalField {
  label: string;
  value: string;
}

export interface ApprovalFields {
  main: ApprovalField | null;
  more: ApprovalField[];
  /** Part of the text is hidden until the details are opened. */
  long: boolean;
}

/** A request card that folds to its header: one of several in the inbox, or tucked away above the composer. */
export interface RequestCardFold {
  folded: boolean;
  onToggle: () => void;
  /** Pinned to the bottom, where opening moves up rather than down. */
  docked?: boolean;
}

export interface RequestDockProps {
  runtimeId: string;
  conversationId: string;
  request: RuntimeRequest;
  /** How many requests are waiting, including this one. */
  count: number;
  runner: CommandRunner;
  gate: CapabilityGate;
  folded: boolean;
  onToggle: () => void;
}
