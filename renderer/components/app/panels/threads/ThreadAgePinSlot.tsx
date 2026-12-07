import { ArchiveRestore, Pin } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { ThreadAgePinSlotProps } from "@/components/app/types/thread-workspace/list.types";
import { ThreadAge } from "./ThreadAge";

/** Archive box with a green tick inside, matching Nora's settled accent color. */
function SettleBoxIcon({ className }: { className?: string }) {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
    <rect width="20" height="5" x="2" y="3" rx="1" />
    <path d="M4 8v11a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8" />
    <path d="m9 14.5 2 2 4-4.5" stroke="currentColor" strokeWidth={2.25} className="text-green-700 dark:text-green-400" />
  </svg>;
}

/**
 * Age stays in a fixed-size trailing cell at rest; hover or keyboard focus reveals action buttons in an overlay so rows never shift.
 * Buttons remain focusable while transparent so keyboard users can reach them.
 */
export function ThreadAgePinSlot({
  updatedAt,
  now,
  title,
  pinned,
  selected = false,
  settled = false,
  onTogglePin,
  onToggleSettled = null,
  settleDisabled = false,
  disabled = false
}: ThreadAgePinSlotProps) {
  const hasActions = Boolean(onTogglePin || onToggleSettled);
  return <>
    <div className="mr-1 flex size-7 shrink-0 items-center justify-center">
      <ThreadAge updatedAt={updatedAt} now={now} className={hasActions ? "transition-opacity group-hover:opacity-0" : undefined} />
    </div>
    {hasActions && <div className={cn(
      "pointer-events-none absolute inset-y-0 right-1 flex items-center gap-0.5 rounded-r-md bg-gradient-to-l opacity-0 transition-opacity",
      "focus-within:pointer-events-auto focus-within:opacity-100 group-hover:pointer-events-auto group-hover:opacity-100",
      onTogglePin && onToggleSettled ? "pl-5" : "pl-1",
      selected ? "from-secondary from-75% to-transparent" : "from-muted from-75% to-transparent"
    )}>
      {onTogglePin && <Button type="button" size="icon" variant="ghost" className="size-6 text-muted-foreground hover:text-foreground"
        aria-label={`${pinned ? "Unpin" : "Pin"} ${title}`} aria-pressed={pinned} tooltip={pinned ? "Unpin" : "Pin"} disabled={disabled} onClick={onTogglePin}>
        <Pin className={cn("size-3", pinned ? "fill-current text-foreground" : "text-muted-foreground")} aria-hidden="true" />
      </Button>}
      {onToggleSettled && <Button type="button" size="icon" variant="ghost" className="size-6 text-muted-foreground hover:text-foreground"
        aria-label={`${settled ? "Reopen" : "Settle"} ${title}`} tooltip={settled ? "Reopen" : "Settle"} disabled={disabled || settleDisabled} onClick={onToggleSettled}>
        {settled ? <ArchiveRestore className="size-3.5" aria-hidden="true" /> : <SettleBoxIcon className="size-3.5" />}
      </Button>}
    </div>}
  </>;
}
