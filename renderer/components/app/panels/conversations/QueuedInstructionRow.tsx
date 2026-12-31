import { useLayoutEffect, useRef, useState } from "react";
import { AlertTriangle, Check, CornerDownRight, GripVertical, LoaderCircle, Pencil, Trash2, X, Zap } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ComposerEditor } from "./ComposerEditor";
import { cn } from "@/lib/utils";
import type { QueuedInstructionRowProps } from "@/components/app/types/nativePanels.types";
import { readIpcErrorMessage } from "@/components/app/logic/ipcErrorMessage";
import { messageLabel, hasMessageAttachments } from "@shared/conversations/messageAttachments";

export function QueuedInstructionRow({ run, position, conversationId, busy, execute, steerTarget, canForceSteer, priorityRunId, reorder }: QueuedInstructionRowProps) {
  const [draft, setDraft] = useState<string | null>(null);
  const label = messageLabel(run.instruction, run);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const restoreFocus = useRef(false);
  useLayoutEffect(() => {
    if (draft === null && restoreFocus.current) { restoreFocus.current = false; trigger.current?.focus(); }
  }, [draft]);
  const disabled = busy || submitting || run.steering === "pending";
  const isPriority = priorityRunId === run.id;
  const allowSteer = Boolean(steerTarget && !run.steering && !run.action);
  const allowForceSteer = Boolean(canForceSteer && !run.steering && !run.action && !isPriority);
  const closeEditor = (): void => {
    restoreFocus.current = true;
    setDraft(null); setError(null);
  };
  const commit = async (kind: "edit-queued" | "remove-queued" | "steer-queued" | "force-steer-queued"): Promise<void> => {
    if (disabled || (kind === "edit-queued" && !draft?.trim() && !hasMessageAttachments(run))) return;
    if (kind === "steer-queued" && (!steerTarget || run.steering)) return;
    if (kind === "force-steer-queued" && (!canForceSteer || run.steering || run.action)) return;
    setSubmitting(true); setError(null);
    try {
      const command = { commandId: crypto.randomUUID(), conversationId, runId: run.id };
      await execute(
        kind === "edit-queued" ? { ...command, kind, instruction: draft ?? run.instruction }
        : kind === "steer-queued" && steerTarget ? { ...command, kind, targetRunId: steerTarget }
        : kind === "force-steer-queued" ? { ...command, kind }
        : { ...command, kind: "remove-queued" }
      );
      if (kind === "edit-queued") closeEditor();
    } catch (cause) { setError(readIpcErrorMessage(cause, "The queued message could not be updated.")); }
    finally { setSubmitting(false); }
  };
  return <li {...reorder?.row} className={cn("group/queued px-3 py-1 transition-colors hover:bg-muted/30", isPriority && "bg-amber-500/5",
    reorder?.dragging && "opacity-50", reorder?.dropEdge === "before" && "shadow-[inset_0_2px_0_0_hsl(var(--primary))]",
    reorder?.dropEdge === "after" && "shadow-[inset_0_-2px_0_0_hsl(var(--primary))]")} aria-label={`Queued message ${position}`}>
    {draft === null ? <div className="flex min-h-7 min-w-0 items-center gap-2">
      {reorder && <button type="button" {...reorder.handle} aria-disabled={reorder.disabled}
        className="-ml-1.5 -mr-1 inline-flex h-6 w-4 shrink-0 cursor-grab items-center justify-center rounded text-muted-foreground/60 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring active:cursor-grabbing aria-disabled:cursor-default"
        aria-label={`Reorder queued message ${position}. Use the up and down arrow keys`} title="Drag to reorder, or use the arrow keys">
        <GripVertical className="size-3.5" aria-hidden="true" />
      </button>}
      <span className={cn("inline-flex size-4 shrink-0 items-center justify-center rounded-full text-[10px] font-medium tabular-nums",
        isPriority ? "bg-amber-500/15 text-amber-700 dark:text-amber-300" : "bg-muted text-muted-foreground")} aria-hidden="true">
        {run.steering === "pending" ? <LoaderCircle className="size-2.5 motion-safe:animate-spin" />
          : run.steering === "unconfirmed" ? <AlertTriangle className="size-2.5 text-amber-600 dark:text-amber-400" />
          : isPriority ? <Zap className="size-2.5" />
          : position}
      </span>
      <button ref={trigger} type="button"
        className="flex min-w-0 flex-1 items-center gap-1.5 rounded-md text-left text-xs text-foreground/85 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
        aria-label={`Edit queued message ${position}`} title={label} disabled={disabled || !!run.steering || !!run.action}
        onClick={() => { setDraft(run.instruction); setError(null); }}>
        <span className="min-w-0 flex-1 truncate">{label}</span>
        {!run.steering && !run.action && <Pencil className="size-3 shrink-0 text-muted-foreground sm:opacity-0 sm:group-hover/queued:opacity-100 sm:group-focus-within/queued:opacity-100" aria-hidden="true" />}
      </button>
      {isPriority && <span role="status" className="inline-flex shrink-0 items-center gap-1 rounded-full bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-medium text-amber-700 dark:text-amber-300">
        <Zap className="size-2.5" aria-hidden="true" />Next
      </span>}
      {run.steering && <span role="status" className="inline-flex shrink-0 items-center gap-1 text-[10px] font-medium text-muted-foreground">
        {run.steering === "pending" ? "Steering…" : "Unconfirmed"}
      </span>}
      <div className="flex shrink-0 items-center gap-0.5">
        {allowSteer && <Button type="button" variant="ghost" size="sm"
          className="h-6 gap-1 px-1.5 text-[11px] text-muted-foreground hover:text-foreground"
          aria-label={`Steer queued message ${position}`} tooltip="Send this message into the current turn without stopping it"
          disabled={disabled} onClick={() => void commit("steer-queued")}>
          <CornerDownRight className="size-3" aria-hidden="true" />Steer
        </Button>}
        {allowForceSteer && <Button type="button" variant="ghost" size={allowSteer ? "icon" : "sm"}
          className={cn("h-6 text-muted-foreground hover:text-amber-600 dark:hover:text-amber-400", allowSteer ? "w-6" : "gap-1 px-1.5 text-[11px]")}
          aria-label={`Force steer queued message ${position}`} tooltip="Stop the current turn and run this message now"
          disabled={disabled} onClick={() => void commit("force-steer-queued")}>
          <Zap className="size-3" aria-hidden="true" />{!allowSteer && "Steer"}
        </Button>}
        <Button type="button" variant="ghost" size="icon"
          className="size-6 shrink-0 text-muted-foreground hover:text-destructive sm:opacity-0 sm:group-hover/queued:opacity-100 sm:group-focus-within/queued:opacity-100"
          aria-label={`Remove queued message ${position}`} tooltip="Remove from queue"
          disabled={disabled} onClick={() => void commit("remove-queued")}>
          <Trash2 className="size-3" aria-hidden="true" />
        </Button>
      </div>
    </div> : <form className="flex items-start gap-2 py-1" onSubmit={(event) => { event.preventDefault(); void commit("edit-queued"); }}>
      <ComposerEditor autoFocus placeholder="Edit queued message" aria-label={`Queued message ${position} text`} className="min-h-16 max-h-32 resize-y border px-2 text-xs focus-visible:ring-1 focus-visible:ring-ring" value={draft} disabled={disabled} onValueChange={setDraft}
        onKeyDown={(event) => { if (event.key === "Escape" && !disabled) { event.preventDefault(); closeEditor(); }
          else if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing && event.keyCode !== 229) { event.preventDefault(); void commit("edit-queued"); } }} />
      <div className="flex shrink-0 gap-0.5"><Button type="submit" variant="ghost" size="icon" className="size-7" disabled={disabled || !draft.trim()} aria-label={`Save queued message ${position}`}><Check className="size-3.5" aria-hidden="true" /></Button>
        <Button type="button" variant="ghost" size="icon" className="size-7" disabled={disabled} aria-label={`Cancel editing queued message ${position}`} onClick={closeEditor}><X className="size-3.5" aria-hidden="true" /></Button></div>
    </form>}
    {(error || run.failure) && <p role="alert" className="pb-1 pl-6 text-xs text-destructive">{error ?? run.failure?.message}</p>}
  </li>;
}
