import type { ComposerAttachments } from "./composerAttachments.types";
import type { IconName } from "./icon.types";
import type { ReactNode } from "react";
import type { ComposerAttachment } from "@shared/types/agentInput.types";

/** What the composer sends: the user's words (possibly empty) and the files already uploaded to the runtime. */
export interface OutgoingMessage {
  instruction: string;
  attachments?: ComposerAttachment[];
}

/** Replaces the send button with Stop while the agent works and the draft is empty (as in Claude and ChatGPT). */
export interface ComposerStop {
  onStop: () => void;
  busy: boolean;
  disabled: boolean;
}

export interface ComposerProps {
  disabledReason: string | null;
  draft: string;
  onDraftChange: (text: string) => void;
  onSend: (message: OutgoingMessage) => Promise<void>;
  placeholder?: string;
  /** Controls on the card's bottom row (the model chip). */
  context?: ReactNode;
  attachments?: ComposerAttachments;
  stop?: ComposerStop | null;
  autoFocus?: boolean;
}

export interface ComposerActionProps {
  label: string;
  icon: IconName;
  busy: boolean;
  disabled: boolean;
  onPress: () => void;
  filled?: boolean;
  /** Sits on its own beside the field, so it gets the field's soft background. */
  standalone?: boolean;
  /** Drawn in the status colour while something is live, e.g. the microphone. */
  active?: boolean;
}
