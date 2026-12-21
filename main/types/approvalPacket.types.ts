import type { LoopIteration, LoopRun, LoopRunRole } from "@shared/appTypes";
import type { ApprovalAttachment } from "@shared/types/org-server/approvals.types";

export interface BuildApprovalPacketInput {
  readonly run: LoopRun;
  readonly role: LoopRunRole;
  readonly iteration: LoopIteration;
  readonly worktreePath: string | null;
}

export interface ApprovalPacket {
  readonly title: string;
  readonly message: string;
  readonly attachments: ApprovalAttachment[];
}
