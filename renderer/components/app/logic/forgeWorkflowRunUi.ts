import type { ForgeWorkflowRunJobDetail } from "@shared/appTypes";
import type { ForgeWorkflowJobSummary, ForgeWorkflowStatusTone } from "@/components/app/types/forge-items/workflowRun.types";

const FAILURE_CONCLUSIONS = new Set(["failure", "failed", "timed_out", "action_required", "startup_failure"]);
const CANCELLED_CONCLUSIONS = new Set(["cancelled", "canceled"]);
const SKIPPED_CONCLUSIONS = new Set(["skipped", "neutral", "manual"]);
const RUNNING_STATUSES = new Set(["in_progress", "running"]);
const QUEUED_STATUSES = new Set(["queued", "pending", "requested", "waiting", "created", "preparing", "scheduled", "waiting_for_resource"]);

/** Shared forge workflow/pipeline status → badge variant (Forge panel + run detail). */
export const resolveForgeWorkflowRunBadgeVariant = (
  conclusion: string | null | undefined,
  status: string
): "success" | "warning" | "destructive" | "outline" => {
  const label = (conclusion ?? status).toLowerCase();
  if (label === "success") {
    return "success";
  }
  if (
    label === "queued" ||
    label === "in_progress" ||
    label === "pending" ||
    label === "requested" ||
    label === "waiting" ||
    label === "running" ||
    label === "created" ||
    label === "preparing" ||
    label === "scheduled"
  ) {
    return "warning";
  }
  if (
    label === "failure" ||
    label === "failed" ||
    label === "cancelled" ||
    label === "canceled" ||
    label === "timed_out" ||
    label === "action_required"
  ) {
    return "destructive";
  }
  return "outline";
};

/** Maps a provider status/conclusion pair onto one visual tone; a conclusion wins over the in-flight status. */
export function resolveForgeWorkflowStatusTone(conclusion: string | null | undefined, status: string): ForgeWorkflowStatusTone {
  const outcome = (conclusion ?? "").toLowerCase();
  const state = status.toLowerCase();
  const label = outcome || state;
  if (label === "success" || label === "passed") return "success";
  if (FAILURE_CONCLUSIONS.has(label)) return "failure";
  if (CANCELLED_CONCLUSIONS.has(label)) return "cancelled";
  if (SKIPPED_CONCLUSIONS.has(label)) return "skipped";
  if (RUNNING_STATUSES.has(state)) return "running";
  if (QUEUED_STATUSES.has(state)) return "queued";
  return "neutral";
}

export function formatForgeWorkflowStatusLabel(conclusion: string | null | undefined, status: string): string {
  const label = (conclusion ?? status).replace(/_/g, " ").trim();
  return label ? label.charAt(0).toUpperCase() + label.slice(1) : "Unknown";
}

export function summarizeForgeWorkflowJobs(jobs: readonly ForgeWorkflowRunJobDetail[]): ForgeWorkflowJobSummary {
  const summary: ForgeWorkflowJobSummary = { total: jobs.length, passed: 0, failed: 0, inFlight: 0 };
  for (const job of jobs) {
    const tone = resolveForgeWorkflowStatusTone(job.conclusion, job.status);
    if (tone === "success") summary.passed += 1;
    else if (tone === "failure") summary.failed += 1;
    else if (tone === "running" || tone === "queued") summary.inFlight += 1;
  }
  return summary;
}

/** The job worth looking at first: the first failure, else the first one still running, else the first job. */
export function pickDefaultForgeWorkflowJobId(jobs: readonly ForgeWorkflowRunJobDetail[]): string | null {
  const tones = jobs.map((job) => resolveForgeWorkflowStatusTone(job.conclusion, job.status));
  const failedIndex = tones.indexOf("failure");
  if (failedIndex >= 0) return jobs[failedIndex]?.id ?? null;
  const runningIndex = tones.findIndex((tone) => tone === "running" || tone === "queued");
  if (runningIndex >= 0) return jobs[runningIndex]?.id ?? null;
  return jobs[0]?.id ?? null;
}
