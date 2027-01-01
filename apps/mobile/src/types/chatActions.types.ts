import type { Conversation } from "@shared/types/conversation/contracts.types";
import type { RuntimeSession } from "@shared/types/remote-access/client/runtimeSession.types";
import type { ReactElement } from "react";
import type { MenuContent } from "./listUi.types";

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

export interface ChatMenuProps {
  session: RuntimeSession;
  target: ChatActionTarget;
  children: (open: () => void) => ReactElement;
}

/** What a chat's menu needs on screen after a choice: the new name, or why a change failed. */
export interface ChatActionDialogsProps {
  renaming: ChatActionTarget | null;
  title: string;
  onTitle: (title: string) => void;
  onRename: () => void;
  onCancelRename: () => void;
  busy: boolean;
  error: string | null;
  failed: boolean;
  onDismissFailure: () => void;
}

export interface ChatMenuApi {
  menuFor: (target: ChatActionTarget) => MenuContent;
  dialogs: ChatActionDialogsProps;
}
