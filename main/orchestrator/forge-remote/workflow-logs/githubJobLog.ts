import type { ForgeWorkflowLogLine, ForgeWorkflowLogLineKind, ForgeWorkflowLogSection } from "@shared/appTypes";
import type { GithubLogStepBoundary, WorkflowLogSectionDraft } from "../../../types/workflowLogs.types";
import { createWorkflowLogSectionDraft, finalizeWorkflowLogSections, splitWorkflowLogLines } from "./logSections";

const TIMESTAMP_PATTERN = /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2})(?:\.(\d+))?Z ?/;
const MARKER_KINDS: Readonly<Record<string, ForgeWorkflowLogLineKind>> = {
  group: "group",
  error: "error",
  warning: "warning",
  notice: "notice",
  debug: "debug",
  command: "command"
};
const MARKER_PATTERN = /^##\[(group|endgroup|error|warning|notice|debug|command|section)\]/;

interface ParsedGithubLine {
  timeMs: number | null;
  line: ForgeWorkflowLogLine | null;
  startsGroup: boolean;
}

function parseGithubLine(raw: string): ParsedGithubLine {
  const stamp = TIMESTAMP_PATTERN.exec(raw);
  const timeMs = stamp ? Date.parse(`${stamp[1]}Z`) + Number(`0.${stamp[2] ?? "0"}`) * 1000 : null;
  const content = stamp ? raw.slice(stamp[0].length) : raw;
  const marker = MARKER_PATTERN.exec(content);
  if (marker) {
    const name = marker[1] ?? "";
    if (name === "endgroup") {
      return { timeMs, line: null, startsGroup: false };
    }
    const text = content.slice(marker[0].length);
    return { timeMs, line: { text, kind: MARKER_KINDS[name] ?? "output" }, startsGroup: name === "group" };
  }
  if (content.startsWith("[command]")) {
    return { timeMs, line: { text: content.slice("[command]".length), kind: "command" }, startsGroup: false };
  }
  return { timeMs, line: { text: content, kind: "output" }, startsGroup: false };
}

function parseSecondMs(value: string | null): number | null {
  if (!value) return null;
  const ms = Date.parse(value);
  return Number.isNaN(ms) ? null : ms;
}

/**
 * Splits a GitHub Actions job log into per-step sections. The log is one timestamped stream, so lines are
 * assigned by step start time. Step times only have second precision, so a line inside the next step's first
 * second moves on only when it is unambiguous: it opens a `##[group]` (how GitHub starts most steps), or the
 * current step had already finished in an earlier second.
 */
export function parseGithubJobLog(
  jobId: string,
  text: string,
  steps: readonly GithubLogStepBoundary[]
): ForgeWorkflowLogSection[] {
  const boundaries = steps
    .filter((step) => step.conclusion !== "skipped")
    .map((step) => ({ step, startMs: parseSecondMs(step.startedAt), endMs: parseSecondMs(step.completedAt) }))
    .filter((boundary): boundary is { step: GithubLogStepBoundary; startMs: number; endMs: number | null } => boundary.startMs !== null)
    .sort((a, b) => a.step.number - b.step.number);

  const drafts: WorkflowLogSectionDraft[] = boundaries.length
    ? boundaries.map(({ step }) => createWorkflowLogSectionDraft(step.name, step.number))
    : [createWorkflowLogSectionDraft("Job output")];

  let current = 0;
  for (const raw of splitWorkflowLogLines(text)) {
    const parsed = parseGithubLine(raw);
    if (parsed.timeMs !== null) {
      let groupAvailable = parsed.startsGroup;
      while (current + 1 < boundaries.length) {
        const next = boundaries[current + 1];
        const active = boundaries[current];
        if (!next || !active || parsed.timeMs < next.startMs) break;
        const ambiguous = parsed.timeMs < next.startMs + 1000;
        const activeEndedEarlier = active.endMs !== null && active.endMs < next.startMs;
        if (ambiguous && !groupAvailable && !activeEndedEarlier) break;
        if (ambiguous) groupAvailable = false;
        current += 1;
      }
    }
    if (parsed.line) {
      drafts[current]?.lines.push(parsed.line);
    }
  }

  return finalizeWorkflowLogSections(jobId, drafts);
}
