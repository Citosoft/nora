import { AttachmentChip } from "./AttachmentChip";
import { AttachmentChipIcon } from "./AttachmentChipIcon";
import { referenceChipTitle } from "@/components/app/logic/attachmentChips";
import type { MessageAttachmentChipsProps } from "@/components/app/types/composerAttachments.types";

/** The files and referenced chats a user sent with a message. */
export function MessageAttachmentChips({ attachments = [], threadReferences = [] }: MessageAttachmentChipsProps) {
  if (!attachments.length && !threadReferences.length) return null;
  return <ul aria-label="Attachments" className="flex max-w-[85%] flex-wrap justify-end gap-2">
    {attachments.map((file) => <AttachmentChip key={file.id} icon={<AttachmentChipIcon subject={{ kind: "file", file }} />} label={file.name} title={file.name} />)}
    {threadReferences.map((reference) => <AttachmentChip key={reference.id} icon={<AttachmentChipIcon subject={{ kind: "reference" }} />}
      label={reference.title} title={referenceChipTitle(reference)} />)}
  </ul>;
}
