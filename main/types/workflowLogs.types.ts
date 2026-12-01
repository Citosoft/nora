import type { ForgeWorkflowLogLine } from "@shared/appTypes";

/** The step timing a GitHub job log is split by. */
export interface GithubLogStepBoundary {
  number: number;
  name: string;
  conclusion: string | null;
  startedAt: string | null;
  completedAt: string | null;
}

/** A section's lines while it is being built, before the size cap is applied. */
export interface WorkflowLogSectionDraft {
  name: string;
  stepNumber: number | null;
  durationMs: number | null;
  open: boolean;
  lines: ForgeWorkflowLogLine[];
}
