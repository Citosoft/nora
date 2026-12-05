import type {
  ForgeProvider,
  ForgeWorkflowJobLog,
  ForgeWorkflowLogLine,
  ForgeWorkflowLogSection,
  ForgeWorkflowRunDetail,
  ForgeWorkflowRunJobDetail
} from "@shared/appTypes";

/** Normalised visual state shared by runs, jobs and steps across GitHub Actions and GitLab pipelines. */
export type ForgeWorkflowStatusTone = "success" | "failure" | "cancelled" | "skipped" | "running" | "queued" | "neutral";

export interface ForgeWorkflowJobSummary {
  total: number;
  passed: number;
  failed: number;
  inFlight: number;
}

export interface ForgeWorkflowRunDetailState {
  detail: ForgeWorkflowRunDetail | null;
  loading: boolean;
  errorMessage: string | null;
  /** Ticks every second while anything in the run is still in flight, so live durations stay current. */
  nowMs: number;
  reload(): void;
}

export interface WorkflowRunPanelProps {
  projectId: string;
  runId: number;
  repoFullName: string | null;
  provider: ForgeProvider;
  onBack(): void;
  onOpenUrl(url: string): void;
}

export interface WorkflowRunStatusGlyphProps {
  tone: ForgeWorkflowStatusTone;
  className?: string;
}

export interface WorkflowRunDocumentHeaderProps {
  detail: ForgeWorkflowRunDetail;
  provider: ForgeProvider;
  nowMs: number;
}

export interface WorkflowRunJobListProps {
  jobs: readonly ForgeWorkflowRunJobDetail[];
  selectedJobId: string | null;
  nowMs: number;
  onSelect(jobId: string): void;
}

export interface WorkflowRunJobStepsProps {
  projectId: string;
  job: ForgeWorkflowRunJobDetail;
  provider: ForgeProvider;
  nowMs: number;
  onOpenUrl(url: string): void;
}

/** One row in the selected job's timeline: a GitHub step or a GitLab log section, with its log slice if loaded. */
export interface WorkflowJobStepRow {
  id: string;
  number: number | null;
  name: string;
  tone: ForgeWorkflowStatusTone;
  durationLabel: string | null;
  section: ForgeWorkflowLogSection | null;
}

export interface ForgeWorkflowJobLogState {
  log: ForgeWorkflowJobLog | null;
  loading: boolean;
  errorMessage: string | null;
  reload(): void;
}

export interface WorkflowRunStepRowProps {
  row: WorkflowJobStepRow;
  expanded: boolean;
  /** Log state for the row's job; drives the placeholder shown when the row has no log slice. */
  logStatus: WorkflowStepLogStatus;
  query: string;
  onToggle(rowId: string): void;
}

export type WorkflowStepLogStatus =
  | { kind: "loading" }
  | { kind: "error"; message: string }
  | { kind: "unavailable"; message: string }
  | { kind: "ready" };

export interface WorkflowRunLogLinesProps {
  lines: readonly ForgeWorkflowLogLine[];
  omittedLineCount: number;
  query: string;
  /** Scroll to the end on first render, where failures usually are. */
  followTail: boolean;
}

export interface WorkflowRunLogToolbarProps {
  query: string;
  matchCount: number | null;
  copyText: string | null;
  onQueryChange(query: string): void;
}

export interface WorkflowLogHighlightProps {
  text: string;
  /** Lower-cased search text to highlight. */
  query: string;
}

export interface WorkflowStepLogPlaceholderProps {
  status: WorkflowStepLogStatus;
  skipped: boolean;
}
