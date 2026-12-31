import { Clipboard, X } from "lucide-react";
import { ReferencePill } from "@/components/app/shared/ReferencePill";
import { ComposerTagPill } from "@/components/app/shared/ComposerTagPill";
import { IssueReferencePill } from "@/components/app/shared/IssueReferencePill";
import type { ComposerPillProps } from "@/components/app/types/composerEditor.types";

export function ComposerPill({ part, disabled, onRemove }: ComposerPillProps) {
  if (part.kind === "issue") return <IssueReferencePill reference={part.reference} />;
  if (part.kind === "tag") return <ComposerTagPill tag={part.tag} />;
  if (part.kind === "mention") return <ReferencePill icon={part.mention.icon} title={part.mention.detail}>{part.mention.name}</ReferencePill>;
  const count = part.paste.count.toLocaleString();
  return <ReferencePill icon={<Clipboard />}>
    Pasted {count} characters
    <button type="button" disabled={disabled} aria-label={`Remove paste of ${count} characters`}
      className="inline-flex size-4 items-center justify-center rounded-full hover:bg-muted-foreground/20 focus-visible:outline-ring"
      onMouseDown={(event) => event.preventDefault()} onClick={onRemove}>
      <X aria-hidden="true" className="size-3" />
    </button>
  </ReferencePill>;
}
