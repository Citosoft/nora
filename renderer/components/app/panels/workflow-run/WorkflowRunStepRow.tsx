import { ChevronRight, LoaderCircle } from "lucide-react";
import type { WorkflowRunStepRowProps, WorkflowStepLogPlaceholderProps } from "@/components/app/types/forge-items/workflowRun.types";
import { cn } from "@/lib/utils";
import { WorkflowRunLogLines } from "./WorkflowRunLogLines";
import { WorkflowRunStatusGlyph } from "./WorkflowRunStatusGlyph";

function StepLogPlaceholder({ status, skipped }: WorkflowStepLogPlaceholderProps) {
  if (status.kind === "loading") {
    return (
      <p role="status" className="flex items-center gap-2 text-xs text-muted-foreground">
        <LoaderCircle className="size-3.5 motion-safe:animate-spin" aria-hidden="true" />
        Loading log…
      </p>
    );
  }
  if (status.kind === "error") return <p role="alert" className="text-xs text-destructive">{status.message}</p>;
  if (status.kind === "unavailable") return <p className="text-xs text-muted-foreground">{status.message}</p>;
  return <p className="text-xs text-muted-foreground">{skipped ? "This step was skipped." : "No output for this step."}</p>;
}

/** A step in the job timeline that discloses its slice of the job log. */
export function WorkflowRunStepRow({ row, expanded, logStatus, query, onToggle }: WorkflowRunStepRowProps) {
  const muted = row.tone === "skipped" || row.tone === "cancelled";
  const panelId = `workflow-step-log-${row.id}`;
  const section = row.section;

  return (
    <li className="min-w-0">
      <button
        type="button"
        onClick={() => onToggle(row.id)}
        aria-expanded={expanded}
        aria-controls={panelId}
        className={cn(
          "group flex min-h-9 w-full min-w-0 items-center gap-2.5 rounded-md px-2 text-left transition-colors hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
          row.tone === "failure" && "bg-rose-500/[0.06] hover:bg-rose-500/[0.1]"
        )}
      >
        <ChevronRight
          className={cn("size-3.5 shrink-0 text-muted-foreground/70 transition-transform motion-reduce:transition-none", expanded && "rotate-90")}
          aria-hidden="true"
        />
        <WorkflowRunStatusGlyph tone={row.tone} />
        <span className={cn("min-w-0 flex-1 truncate text-[13px]", muted ? "text-muted-foreground" : "text-foreground", row.tone === "failure" && "font-medium")}>
          {row.number !== null && <span className="mr-2 font-mono text-[11px] tabular-nums text-muted-foreground/70">{row.number}</span>}
          {row.name}
        </span>
        {row.durationLabel && <span className="shrink-0 text-[11px] tabular-nums text-muted-foreground">{row.durationLabel}</span>}
      </button>
      {expanded && (
        <div id={panelId} className="pb-3 pl-8 pr-1 pt-1.5">
          {section && section.lines.length > 0 ? (
            <WorkflowRunLogLines
              lines={section.lines}
              omittedLineCount={section.omittedLineCount}
              query={query}
              followTail={row.tone === "failure" || row.tone === "running"}
            />
          ) : (
            <StepLogPlaceholder status={logStatus} skipped={row.tone === "skipped"} />
          )}
        </div>
      )}
    </li>
  );
}
