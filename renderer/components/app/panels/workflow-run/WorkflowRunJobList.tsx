import { WorkspaceHomeHeading } from "@/components/app/panels/workspace-home/WorkspaceHomeHeading";
import { formatForgeWorkflowDurationOnlyLine, getForgeWorkflowTimingParts } from "@/components/app/logic/formatForgeWorkflowRunTiming";
import { formatForgeWorkflowStatusLabel, resolveForgeWorkflowStatusTone } from "@/components/app/logic/forgeWorkflowRunUi";
import type { WorkflowRunJobListProps } from "@/components/app/types/forge-items/workflowRun.types";
import { cn } from "@/lib/utils";
import { WorkflowRunStatusGlyph } from "./WorkflowRunStatusGlyph";

/** Vertical job navigator: one hairline list, the selected job marked by a filled row rather than a card. */
export function WorkflowRunJobList({ jobs, selectedJobId, nowMs, onSelect }: WorkflowRunJobListProps) {
  return (
    <nav aria-labelledby="workflow-run-jobs">
      <WorkspaceHomeHeading id="workflow-run-jobs" count={jobs.length}>Jobs</WorkspaceHomeHeading>
      <ul className="-mx-2 space-y-px">
        {jobs.map((job) => {
          const selected = job.id === selectedJobId;
          const tone = resolveForgeWorkflowStatusTone(job.conclusion, job.status);
          const duration = formatForgeWorkflowDurationOnlyLine(getForgeWorkflowTimingParts(job.startedAt, job.completedAt, job.status, nowMs));
          return (
            <li key={job.id}>
              <button
                type="button"
                onClick={() => onSelect(job.id)}
                aria-current={selected ? "true" : undefined}
                aria-label={`${job.name}, ${formatForgeWorkflowStatusLabel(job.conclusion, job.status)}${duration ? `, ${duration}` : ""}`}
                className={cn(
                  "flex w-full min-w-0 items-center gap-2.5 rounded-md px-2 py-1.5 text-left text-[13px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  selected ? "bg-muted text-foreground" : "text-foreground/85 hover:bg-muted/50 hover:text-foreground"
                )}
              >
                <WorkflowRunStatusGlyph tone={tone} className="size-3.5" />
                <span className={cn("min-w-0 flex-1 truncate", selected && "font-medium")}>{job.name}</span>
                {duration && <span className="shrink-0 text-[11px] tabular-nums text-muted-foreground">{duration}</span>}
              </button>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
