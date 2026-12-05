import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { AttachmentChipProps } from "@/components/app/types/composerAttachments.types";

/** One attached file or referenced chat; removable in the composer, read-only on a sent message. */
export function AttachmentChip({ icon, label, title, remove }: AttachmentChipProps) {
  return <li className={`flex min-w-0 max-w-full items-center gap-1 rounded-md border bg-muted/40 py-1 pl-2 text-xs ${remove ? "pr-1" : "pr-2"}`} title={title}>
    {icon}
    <span className="max-w-48 truncate">{label}</span>
    {remove && <Button type="button" variant="ghost" size="icon" className="size-5 shrink-0" disabled={remove.disabled}
      aria-label={remove.label} onClick={remove.onRemove}><X className="size-3" aria-hidden="true" /></Button>}
  </li>;
}
