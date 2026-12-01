import type { ForgeWorkflowLogLine, ForgeWorkflowLogLineKind, ForgeWorkflowLogSection } from "@shared/appTypes";
import type { WorkflowLogSectionDraft } from "../../../types/workflowLogs.types";
import { createWorkflowLogSectionDraft, finalizeWorkflowLogSections, splitWorkflowLogLines, stripAnsi } from "./logSections";

const SECTION_MARKER = /(?:\x1b\[0K)?section_(start|end):(\d+):([^\s[\r\x1b]+)(?:\[[^\]]*\])?\r?(?:\x1b\[0K)?/g;
const LOOSE_OUTPUT_NAME = "Job output";

function humanizeSectionName(name: string): string {
  const words = name.replace(/[_-]+/g, " ").trim();
  return words ? words.charAt(0).toUpperCase() + words.slice(1) : "Section";
}

/** GitLab redraws progress output with carriage returns; only the final redraw is worth showing. */
function lastRedraw(segment: string): string {
  if (!segment.includes("\r")) return segment;
  const parts = segment.split("\r").filter((part) => stripAnsi(part).trim().length > 0);
  return parts[parts.length - 1] ?? "";
}

function classifyGitlabLine(text: string): ForgeWorkflowLogLineKind {
  const plain = stripAnsi(text).trimStart();
  if (plain.startsWith("ERROR:")) return "error";
  if (plain.startsWith("WARNING:")) return "warning";
  if (plain.startsWith("$ ")) return "command";
  return "output";
}

function toLine(text: string): ForgeWorkflowLogLine {
  return { text, kind: classifyGitlabLine(text) };
}

/**
 * Splits a GitLab job trace into its top-level `section_start`/`section_end` blocks (prepare, get sources,
 * script, artifacts, …). Nested sections stay inside their parent as group lines; output between sections is
 * kept in a "Job output" section so nothing is dropped.
 */
export function parseGitlabJobLog(jobId: string, text: string): ForgeWorkflowLogSection[] {
  const drafts: WorkflowLogSectionDraft[] = [];
  let current: WorkflowLogSectionDraft | null = null;
  let currentStartSec: number | null = null;
  let depth = 0;

  const looseSection = (): WorkflowLogSectionDraft => {
    if (!current) {
      const previous = drafts[drafts.length - 1];
      current = previous && previous.name === LOOSE_OUTPUT_NAME && !previous.open ? previous : createWorkflowLogSectionDraft(LOOSE_OUTPUT_NAME);
      if (current !== previous) drafts.push(current);
    }
    return current;
  };

  for (const raw of splitWorkflowLogLines(text)) {
    const markers = [...raw.matchAll(SECTION_MARKER)];
    if (!markers.length) {
      looseSection().lines.push(toLine(lastRedraw(raw)));
      continue;
    }

    const leading = lastRedraw(raw.slice(0, markers[0]?.index ?? 0));
    if (stripAnsi(leading).trim()) looseSection().lines.push(toLine(leading));

    markers.forEach((marker, index) => {
      const [matched, kind, stamp, name = "section"] = marker;
      const end = (marker.index ?? 0) + matched.length;
      const following = lastRedraw(raw.slice(end, markers[index + 1]?.index ?? raw.length));
      const followingPlain = stripAnsi(following).trim();
      const atSec = Number(stamp);

      if (kind === "start") {
        depth += 1;
        if (depth === 1) {
          current = createWorkflowLogSectionDraft(followingPlain || humanizeSectionName(name));
          current.open = true;
          currentStartSec = atSec;
          drafts.push(current);
        } else if (followingPlain) {
          looseSection().lines.push({ text: following, kind: "group" });
        }
        return;
      }

      if (depth === 1 && current) {
        const closing: WorkflowLogSectionDraft = current;
        closing.open = false;
        closing.durationMs = currentStartSec !== null && atSec >= currentStartSec ? (atSec - currentStartSec) * 1000 : null;
        current = null;
        currentStartSec = null;
      }
      depth = Math.max(0, depth - 1);
      if (followingPlain) looseSection().lines.push(toLine(following));
    });
  }

  return finalizeWorkflowLogSections(jobId, drafts);
}
