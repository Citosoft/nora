import type { ReactNode } from "react";
import type { ComposerAttachment } from "@shared/types/agentInput.types";
import type { MessageAttachments } from "@shared/types/conversation/messageAttachments.types";

export interface ComposerAttachmentsInput {
  attachments: readonly ComposerAttachment[];
  disabled: boolean;
  onAdd(attachments: readonly ComposerAttachment[]): void;
}

export interface NativeComposerAttachmentsProps {
  trailingAction?: ReactNode;
  attachments: readonly ComposerAttachment[];
  /** Files cannot be attached here at all, so no control is offered. */
  unavailable?: boolean;
  disabled: boolean;
  saving: boolean;
  error: string | null;
  onFiles(files: readonly File[]): void;
  onRemove(id: string): void;
}

export interface AttachmentImageThumbnailProps { attachment: ComposerAttachment; }

export interface AttachmentChipProps {
  icon: ReactNode;
  label: string;
  title: string;
  /** Present only where the chip can be removed (the composer). */
  remove?: { label: string; disabled: boolean; onRemove(): void };
}

export interface AttachmentChipIconProps {
  subject: { kind: "file"; file: ComposerAttachment } | { kind: "reference" };
}

export type MessageAttachmentChipsProps = MessageAttachments;
