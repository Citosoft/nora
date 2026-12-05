import { AttachmentChip } from "./AttachmentChip";
import { AttachmentChipIcon } from "./AttachmentChipIcon";
import { referenceChipTitle } from "@/components/app/logic/attachmentChips";
import type { NativeThreadReferenceChipsProps } from "@/components/app/types/threadReferences.types";

export function NativeThreadReferenceChips({ references, disabled, onRemove }: NativeThreadReferenceChipsProps) {
  if (!references.length) return null;
  return <ul aria-label="Referenced chats" className="flex flex-wrap gap-2">
      {references.map((reference) => <AttachmentChip key={reference.id} icon={<AttachmentChipIcon subject={{ kind: "reference" }} />} label={reference.title}
        title={referenceChipTitle(reference)} remove={{ label: `Remove referenced chat ${reference.title}`, disabled, onRemove: () => onRemove(reference.id) }} />)}
  </ul>;
}
