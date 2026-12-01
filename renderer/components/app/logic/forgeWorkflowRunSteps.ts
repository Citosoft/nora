import type { ForgeWorkflowJobLog, ForgeWorkflowLogLine, ForgeWorkflowLogSection, ForgeWorkflowRunJobDetail } from "@shared/appTypes";
import { stripAnsiText } from "@/components/app/logic/ansiText";
import {
  formatForgeWorkflowDurationMs,
  formatForgeWorkflowDurationOnlyLine,
  getForgeWorkflowTimingParts
} from "@/components/app/logic/formatForgeWorkflowRunTiming";
import { resolveForgeWorkflowStatusTone } from "@/components/app/logic/forgeWorkflowRunUi";
import type { ForgeWorkflowStatusTone, WorkflowJobStepRow } from "@/components/app/types/forge-items/workflowRun.types";

function readySections(log: ForgeWorkflowJobLog | null): ForgeWorkflowLogSection[] {
  return log?.state === "ready" ? log.sections : [];
}

/** GitLab sections carry no status, so it is inferred from errors, whether the section is still open, and the job. */
function resolveSectionTone(
  section: ForgeWorkflowLogSection,
  isLast: boolean,
  jobTone: ForgeWorkflowStatusTone
): ForgeWorkflowStatusTone {
  if (section.hasErrors) return "failure";
  const jobInFlight = jobTone === "running" || jobTone === "queued";
  if (section.open) return jobInFlight ? "running" : isLast && jobTone !== "success" ? jobTone : "neutral";
  if (isLast && (jobTone === "failure" || jobTone === "cancelled")) return jobTone;
  return "success";
}

/**
 * Builds the selected job's timeline. GitHub jobs list their steps and the log is matched to them by step
 * number; GitLab jobs have no steps, so the log's sections become the rows once the log has loaded.
 */
export function buildWorkflowJobStepRows(
  job: ForgeWorkflowRunJobDetail,
  log: ForgeWorkflowJobLog | null,
  nowMs: number
): WorkflowJobStepRow[] {
  const sections = readySections(log);

  if (job.steps.length) {
    const rows: WorkflowJobStepRow[] = job.steps.map((step) => ({
      id: `step:${step.id}`,
      number: step.number,
      name: step.name,
      tone: resolveForgeWorkflowStatusTone(step.conclusion, step.status),
      durationLabel: formatForgeWorkflowDurationOnlyLine(getForgeWorkflowTimingParts(step.startedAt, step.completedAt, step.status, nowMs)),
      section: sections.find((section) => section.stepNumber === step.number) ?? null
    }));
    const unmatched = sections.filter((section) => section.stepNumber === null && section.lines.length > 0);
    return [
      ...rows,
      ...unmatched.map((section) => ({ id: `section:${section.id}`, number: null, name: section.name, tone: "neutral" as const, durationLabel: null, section }))
    ];
  }

  const jobTone = resolveForgeWorkflowStatusTone(job.conclusion, job.status);
  return sections.map((section, index) => ({
    id: `section:${section.id}`,
    number: index + 1,
    name: section.name,
    tone: resolveSectionTone(section, index === sections.length - 1, jobTone),
    durationLabel: section.durationMs !== null ? formatForgeWorkflowDurationMs(section.durationMs) : null,
    section
  }));
}

/** The row to open on arrival: the first failure that has output, else nothing (successful runs stay collapsed). */
export function pickAutoExpandedStepRowId(rows: readonly WorkflowJobStepRow[]): string | null {
  return rows.find((row) => row.tone === "failure" && (row.section?.lines.length ?? 0) > 0)?.id ?? null;
}

export function workflowLogLineMatches(line: ForgeWorkflowLogLine, normalizedQuery: string): boolean {
  return normalizedQuery.length > 0 && stripAnsiText(line.text).toLowerCase().includes(normalizedQuery);
}

export function countWorkflowLogMatches(rows: readonly WorkflowJobStepRow[], query: string): number {
  const normalized = query.trim().toLowerCase();
  if (!normalized) return 0;
  return rows.reduce((total, row) => total + (row.section?.lines.filter((line) => workflowLogLineMatches(line, normalized)).length ?? 0), 0);
}

/** Plain-text export of a job log for the clipboard: one heading per step, colour codes removed. */
export function formatWorkflowJobLogText(jobName: string, rows: readonly WorkflowJobStepRow[]): string {
  const blocks = rows
    .filter((row) => row.section && row.section.lines.length > 0)
    .map((row) => {
      const section = row.section;
      const heading = `## ${row.number !== null ? `${row.number}. ` : ""}${row.name}`;
      const omitted = section && section.omittedLineCount > 0 ? [`… ${section.omittedLineCount} earlier lines omitted`] : [];
      const lines = section ? section.lines.map((line) => stripAnsiText(line.text)) : [];
      return [heading, ...omitted, ...lines].join("\n");
    });
  return [`# ${jobName}`, ...blocks].join("\n\n");
}
