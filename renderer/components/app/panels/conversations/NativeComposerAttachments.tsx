import { useRef } from "react";
import { Loader2, Paperclip } from "lucide-react";
import { AttachmentChip } from "./AttachmentChip";
import { AttachmentChipIcon } from "./AttachmentChipIcon";
import { Button } from "@/components/ui/button";
import type { NativeComposerAttachmentsProps } from "@/components/app/types/composerAttachments.types";

export function NativeComposerAttachments({ attachments, disabled, unavailable = false, saving, error, onFiles, onRemove, trailingAction }: NativeComposerAttachmentsProps) {
  const picker = useRef<HTMLInputElement>(null);
  return <div className="space-y-2">
    {!!attachments.length && <ul aria-label="Attached files" className="flex flex-wrap gap-2">
      {attachments.map((file) => <AttachmentChip key={file.id} icon={<AttachmentChipIcon subject={{ kind: "file", file }} />} label={file.name} title={file.name}
        remove={{ label: `Remove ${file.name}`, disabled: disabled || saving, onRemove: () => onRemove(file.id) }} />)}
    </ul>}
    <input ref={picker} type="file" multiple hidden disabled={disabled || saving} aria-label="Choose attachments"
      onChange={(event) => { onFiles(Array.from(event.currentTarget.files ?? [])); event.currentTarget.value = ""; }} />
    <div className="flex flex-wrap items-center gap-1">
    {!unavailable && <Button type="button" variant="ghost" size="sm" className="h-7 gap-1 px-2 text-xs text-muted-foreground" disabled={disabled || saving}
      title="Attach files (up to 10 files, 20 MB each), or paste or drop them here" onClick={() => picker.current?.click()}>
      {saving ? <Loader2 className="size-3.5 animate-spin" aria-hidden="true" /> : <Paperclip className="size-3.5" aria-hidden="true" />}
      {saving ? "Saving attachments…" : "Attach files"}
    </Button>}
    {trailingAction}
    </div>
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
  </div>;
}
