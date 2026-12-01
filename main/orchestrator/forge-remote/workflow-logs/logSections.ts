import type { ForgeWorkflowLogLine, ForgeWorkflowLogSection } from "@shared/appTypes";
import type { WorkflowLogSectionDraft } from "../../../types/workflowLogs.types";

/** Logs are kept from the end, where failures usually are; these bounds keep IPC payloads and rendering cheap. */
export const MAX_WORKFLOW_LOG_CHARS = 4_000_000;
export const MAX_WORKFLOW_LOG_SECTION_LINES = 2_000;

const ANSI_PATTERN = /\x1b\[[0-9;?]*[A-Za-z]/g;

export function stripAnsi(text: string): string {
  return text.replace(ANSI_PATTERN, "");
}

/** Keeps the tail of an oversized log, starting on a whole line. */
export function limitWorkflowLogText(text: string): string {
  const withoutBom = text.replace(/^﻿/, "");
  if (withoutBom.length <= MAX_WORKFLOW_LOG_CHARS) {
    return withoutBom;
  }
  const tail = withoutBom.slice(-MAX_WORKFLOW_LOG_CHARS);
  const firstBreak = tail.indexOf("\n");
  return firstBreak >= 0 ? tail.slice(firstBreak + 1) : tail;
}

export function splitWorkflowLogLines(text: string): string[] {
  const lines = limitWorkflowLogText(text).split(/\r?\n/);
  if (lines.length && lines[lines.length - 1] === "") {
    lines.pop();
  }
  return lines;
}

export function createWorkflowLogSectionDraft(
  name: string,
  stepNumber: number | null = null
): WorkflowLogSectionDraft {
  return { name, stepNumber, durationMs: null, open: false, lines: [] };
}

function hasErrorLine(lines: readonly ForgeWorkflowLogLine[]): boolean {
  return lines.some((line) => line.kind === "error");
}

/** Finalises drafts: drops empty unnamed output, flags errors and caps each section to its last lines. */
export function finalizeWorkflowLogSections(
  jobId: string,
  drafts: readonly WorkflowLogSectionDraft[]
): ForgeWorkflowLogSection[] {
  return drafts
    .filter((draft) => draft.lines.length > 0 || draft.stepNumber !== null || draft.open || draft.durationMs !== null)
    .map((draft, index) => {
      const omittedLineCount = Math.max(0, draft.lines.length - MAX_WORKFLOW_LOG_SECTION_LINES);
      return {
        id: `${jobId}:${index}`,
        name: draft.name,
        stepNumber: draft.stepNumber,
        durationMs: draft.durationMs,
        open: draft.open,
        hasErrors: hasErrorLine(draft.lines),
        lines: omittedLineCount > 0 ? draft.lines.slice(omittedLineCount) : draft.lines,
        omittedLineCount
      };
    });
}
