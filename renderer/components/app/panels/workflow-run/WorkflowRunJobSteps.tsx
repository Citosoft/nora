import { useMemo, useState } from "react";
import { ArrowUpRight, LoaderCircle } from "lucide-react";
import { useForgeWorkflowJobLog } from "@/components/app/hooks/useForgeWorkflowJobLog";
import { formatForgeWorkflowTimingLine, getForgeWorkflowTimingParts } from "@/components/app/logic/formatForgeWorkflowRunTiming";
import {
  buildWorkflowJobStepRows,
  countWorkflowLogMatches,
  formatWorkflowJobLogText,
  pickAutoExpandedStepRowId,
  workflowLogLineMatches
} from "@/components/app/logic/forgeWorkflowRunSteps";
import { formatForgeWorkflowStatusLabel, resolveForgeWorkflowStatusTone } from "@/components/app/logic/forgeWorkflowRunUi";
import type { WorkflowRunJobStepsProps, WorkflowStepLogStatus } from "@/components/app/types/forge-items/workflowRun.types";
import { Button } from "@/components/ui/button";
import { WorkflowRunLogToolbar } from "./WorkflowRunLogToolbar";
import { WorkflowRunStatusGlyph } from "./WorkflowRunStatusGlyph";
import { WorkflowRunStepRow } from "./WorkflowRunStepRow";

/** The selected job: title, log search/copy, and a step timeline whose rows open onto their log output. */
export function WorkflowRunJobSteps({ projectId, job, provider, nowMs, onOpenUrl }: WorkflowRunJobStepsProps) {
  const tone = resolveForgeWorkflowStatusTone(job.conclusion, job.status);
  const live = tone === "running" || tone === "queued";
  const { log, loading, errorMessage } = useForgeWorkflowJobLog(projectId, job.id, live);
  const [overrides, setOverrides] = useState<ReadonlyMap<string, boolean>>(new Map());
  const [query, setQuery] = useState("");

  const rows = useMemo(() => buildWorkflowJobStepRows(job, log, nowMs), [job, log, nowMs]);
  const autoExpandedId = pickAutoExpandedStepRowId(rows);
  const normalizedQuery = query.trim().toLowerCase();
  const matchCount = normalizedQuery ? countWorkflowLogMatches(rows, query) : null;
  const hasLogLines = rows.some((row) => (row.section?.lines.length ?? 0) > 0);
  const copyText = useMemo(() => (hasLogLines ? formatWorkflowJobLogText(job.name, rows) : null), [hasLogLines, job.name, rows]);
  const timing = formatForgeWorkflowTimingLine(getForgeWorkflowTimingParts(job.startedAt, job.completedAt, job.status, nowMs));
  const providerName = provider === "gitlab" ? "GitLab" : "GitHub";

  const logStatus: WorkflowStepLogStatus = log?.state === "unavailable"
    ? { kind: "unavailable", message: log.message }
    : !log && errorMessage
      ? { kind: "error", message: errorMessage }
      : !log && loading
        ? { kind: "loading" }
        : { kind: "ready" };

  // Explicit toggles win; otherwise a search opens every step with a match, and arrival opens the first failure.
  const isExpanded = (rowId: string, hasMatch: boolean): boolean =>
    overrides.get(rowId) ?? (normalizedQuery ? hasMatch : rowId === autoExpandedId);

  return (
    <section aria-labelledby="workflow-run-job-title" className="min-w-0">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border/60 pb-4">
        <div className="flex min-w-0 items-start gap-2.5">
          <WorkflowRunStatusGlyph tone={tone} className="mt-0.5" />
          <div className="min-w-0">
            <h2 id="workflow-run-job-title" className="break-words text-base font-semibold tracking-tight text-foreground">{job.name}</h2>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {formatForgeWorkflowStatusLabel(job.conclusion, job.status)}
              {timing && <span className="tabular-nums"> · {timing}</span>}
              {live && log?.state === "ready" && <span> · following live</span>}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          <WorkflowRunLogToolbar query={query} matchCount={matchCount} copyText={copyText} onQueryChange={(next) => {
              setQuery(next);
              setOverrides(new Map());
            }} />
          {job.webUrl && (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="size-8 text-muted-foreground hover:text-foreground"
              aria-label={`Open job on ${providerName}`}
              tooltip={`Open on ${providerName}`}
              onClick={() => job.webUrl && onOpenUrl(job.webUrl)}
            >
              <ArrowUpRight className="size-3.5" aria-hidden="true" />
            </Button>
          )}
        </div>
      </div>

      {rows.length ? (
        <ol className="mt-2 space-y-px">
          {rows.map((row) => {
            const hasMatch = Boolean(normalizedQuery && row.section?.lines.some((line) => workflowLogLineMatches(line, normalizedQuery)));
            return (
              <WorkflowRunStepRow
                key={row.id}
                row={row}
                expanded={isExpanded(row.id, hasMatch)}
                logStatus={logStatus}
                query={query}
                onToggle={(rowId) => {
                  setOverrides((current) => new Map(current).set(rowId, !isExpanded(rowId, hasMatch)));
                }}
              />
            );
          })}
        </ol>
      ) : logStatus.kind === "loading" ? (
        <p role="status" className="flex items-center justify-center gap-2 py-8 text-sm text-muted-foreground">
          <LoaderCircle className="size-4 motion-safe:animate-spin" aria-hidden="true" />
          Loading log…
        </p>
      ) : (
        <p className="py-8 text-center text-sm text-muted-foreground">
          {logStatus.kind === "error" || logStatus.kind === "unavailable" ? logStatus.message : "No steps recorded for this job."}
        </p>
      )}
    </section>
  );
}
