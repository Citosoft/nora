import { GitBranch } from "lucide-react";
import { formatRelativeForgeAge } from "@/components/app/logic/forge-items/hub";
import { formatForgeWorkflowDurationOnlyLine, getForgeWorkflowRunTimingParts } from "@/components/app/logic/formatForgeWorkflowRunTiming";
import {
  formatForgeWorkflowStatusLabel,
  resolveForgeWorkflowStatusTone,
  summarizeForgeWorkflowJobs
} from "@/components/app/logic/forgeWorkflowRunUi";
import { ReferencePill } from "@/components/app/shared/ReferencePill";
import type { WorkflowRunDocumentHeaderProps } from "@/components/app/types/forge-items/workflowRun.types";
import { ForgeProviderIcon } from "@/components/app/views/ForgeProviderIcon";
import { WorkflowRunStatusGlyph } from "./WorkflowRunStatusGlyph";

/** Scrolling run header: reference, status and branch, the run name, then a one-line summary. */
export function WorkflowRunDocumentHeader({ detail, provider, nowMs }: WorkflowRunDocumentHeaderProps) {
  const tone = resolveForgeWorkflowStatusTone(detail.conclusion, detail.status);
  const jobs = summarizeForgeWorkflowJobs(detail.jobs);
  const duration = formatForgeWorkflowDurationOnlyLine(getForgeWorkflowRunTimingParts(detail, nowMs));
  const updated = formatRelativeForgeAge(detail.updatedAt, nowMs);
  const jobParts = [
    `${jobs.total} ${jobs.total === 1 ? "job" : "jobs"}`,
    jobs.failed > 0 ? `${jobs.failed} failed` : null,
    jobs.inFlight > 0 ? `${jobs.inFlight} in progress` : null
  ].filter(Boolean);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2.5">
        <ReferencePill icon={<ForgeProviderIcon provider={provider} className="size-3.5" />} title={detail.webUrl}>
          <span className="sr-only">{provider === "gitlab" ? "GitLab pipeline" : "GitHub Actions run"} </span>
          <span className="font-mono">#{detail.id}</span>
        </ReferencePill>
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-foreground/90">
          <WorkflowRunStatusGlyph tone={tone} className="size-3.5" />
          {formatForgeWorkflowStatusLabel(detail.conclusion, detail.status)}
        </span>
        {detail.branch && (
          <span className="inline-flex max-w-full items-center gap-1.5 rounded-md border border-border/60 bg-muted/35 px-2 py-0.5 font-mono text-[11px] text-foreground/85">
            <GitBranch className="size-3 shrink-0 text-muted-foreground" aria-hidden="true" />
            <span className="truncate">{detail.branch}</span>
          </span>
        )}
      </div>

      <h1 className="break-words text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">{detail.name}</h1>

      <p className="flex flex-wrap items-center gap-x-1.5 text-xs text-muted-foreground">
        {detail.event && <span className="font-medium capitalize text-foreground/85">{detail.event.replace(/_/g, " ")}</span>}
        {detail.event && <span aria-hidden="true">·</span>}
        <span>{jobParts.join(", ")}</span>
        {duration && (
          <>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">{duration}</span>
          </>
        )}
        {updated && (
          <>
            <span aria-hidden="true">·</span>
            <span title={new Date(detail.updatedAt).toLocaleString()}>Updated {updated.toLowerCase()}</span>
          </>
        )}
      </p>
    </div>
  );
}
