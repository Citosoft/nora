import type { Conversation } from "@shared/types/conversation/contracts.types";
import type { RuntimeSession } from "@shared/types/remote-access/client/runtimeSession.types";

/** The chat a menu was opened for. */
export interface ChatActionTarget {
  conversation: Pick<Conversation, "id" | "title" | "archivedAt">;
  /** Work is running or queued, which the computer won't archive. */
  busy: boolean;
}

export interface ChatActionsProps {
  session: RuntimeSession;
  target: ChatActionTarget | null;
  onClose: () => void;
}
