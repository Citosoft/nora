import { ListOrdered, PauseCircle, Play } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { NativeQueueProps } from "@/components/app/types/nativePanels.types";
import { useQueueReorder } from "@/components/app/hooks/useQueueReorder";
import { QueuedInstructionRow } from "./QueuedInstructionRow";

export function NativeQueue({ conversationId, runs, paused, busy, execute, steerTarget, canForceSteer, priorityRunId }: NativeQueueProps) {
  const { ordered, reorderProps, error, announcement } = useQueueReorder({ conversationId, runs, busy, execute, priorityRunId });
  if (!runs.length) return null;
  return <section aria-label="Queued instructions" className="mx-4 overflow-hidden rounded-t-lg border border-b-0 border-border/60 bg-card/80 shadow-xs sm:mx-8">
    <div className="flex min-h-9 items-center justify-between gap-2 border-b border-border/60 bg-muted/40 px-3 py-1.5 text-xs text-muted-foreground">
      <div className="flex min-w-0 items-center gap-2">
        {paused
          ? <PauseCircle className="size-3.5 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden="true" />
          : <ListOrdered className="size-3.5 shrink-0 text-primary/80" aria-hidden="true" />}
        <h2 className="truncate font-medium text-foreground/90">{runs.length} queued</h2>
        {paused && <span className="rounded-full border border-amber-500/30 bg-amber-500/10 px-1.5 py-0.5 text-[10px] font-medium text-amber-700 dark:text-amber-300">Paused</span>}
      </div>
      {paused && <Button type="button" variant="ghost" size="sm"
        className={cn("h-6 gap-1 px-2 text-xs text-foreground hover:bg-background/80")}
        disabled={busy}
        onClick={() => void execute({ kind: "continue-queue", commandId: crypto.randomUUID(), conversationId })}>
        <Play className="size-3 fill-current" aria-hidden="true" />Continue queue
      </Button>}
    </div>
    <ol className="max-h-48 divide-y divide-border/40 overflow-y-auto py-0.5">
      {ordered.map((run, index) => <QueuedInstructionRow key={run.id} run={run} reorder={reorderProps(run.id)} position={index + 1} conversationId={conversationId}
        busy={busy} execute={execute} steerTarget={steerTarget} canForceSteer={canForceSteer} priorityRunId={priorityRunId} />)}
    </ol>
    {error && <p role="alert" className="px-3 pb-1.5 text-xs text-destructive">{error}</p>}
    <p role="status" className="sr-only">{announcement}</p>
  </section>;
}
