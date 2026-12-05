import { File, MessagesSquare } from "lucide-react";
import { AttachmentImageThumbnail } from "./AttachmentImageThumbnail";
import type { AttachmentChipIconProps } from "@/components/app/types/composerAttachments.types";

/** An image's thumbnail, or a file or chat icon. */
export function AttachmentChipIcon({ subject }: AttachmentChipIconProps) {
  if (subject.kind === "reference") return <MessagesSquare className="size-3.5 shrink-0" aria-hidden="true" />;
  return subject.file.mimeType.startsWith("image/") ? <AttachmentImageThumbnail attachment={subject.file} />
    : <File className="size-3.5 shrink-0" aria-hidden="true" />;
}
