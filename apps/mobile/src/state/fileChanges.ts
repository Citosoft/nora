import { parsePatchLines, patchLineCounts } from "@shared/conversations/diff";
import type { DiffLineCounts } from "@shared/types/conversation/diff.types";
import type { TimelineItemOf } from "@/types/conversationState.types";
import type { DiffRow, FileChange } from "@/types/fileChanges.types";

const missingPatch = "The changes to this file weren't included. Open it in Nora Desktop to see them.";
const patchNotes = { binary: "Binary file", "too-large": "This change is too large to show here. Open it in Nora Desktop.", text: missingPatch } as const;

/** The files behind a "changes" or "review" row, or none when the runtime only observed the workspace. */
export function fileChangesOf(item: TimelineItemOf<"changes"> | TimelineItemOf<"review">): FileChange[] {
  if (item.kind === "changes") {
    return item.paths.map((path) => {
      const patch = item.patches?.[path] ?? null;
      return { path, kind: null, patch, counts: patchLineCounts(patch), note: patch ? null : missingPatch };
    });
  }
  if (item.result.status !== "ready") return [];
  if (item.result.scope === "workspace") return item.result.paths.map((path) => ({ path, kind: null, patch: null, counts: null, note: missingPatch }));
  return item.result.changes.map(({ path, kind, patch, presentation }) => ({
    path, kind, patch, counts: patchLineCounts(patch), note: patch ? null : patchNotes[presentation]
  }));
}

/** Hunk headers and edited lines only: Git's file headers repeat what the file row already says. */
function visibleLines(patch: string) {
  return parsePatchLines(patch).filter(({ kind, text }) => kind !== "metadata" || text.startsWith("@@"));
}

export function diffRows(changes: readonly FileChange[], collapsed: ReadonlySet<string>): DiffRow[] {
  return changes.flatMap((change): DiffRow[] => {
    const open = !collapsed.has(change.path);
    const header: DiffRow = { kind: "file", key: change.path, change, open };
    if (!open) return [header];
    if (!change.patch) return [header, { kind: "note", key: `${change.path}:note`, text: change.note ?? missingPatch }];
    return [header, ...visibleLines(change.patch).map((line, index): DiffRow => ({ kind: "line", key: `${change.path}:${index}`, line }))];
  });
}

/** Added and removed lines across every file whose patch is known. */
export function totalCounts(changes: readonly FileChange[]): DiffLineCounts | null {
  const known = changes.flatMap(({ counts }) => counts ? [counts] : []);
  if (!known.length) return null;
  return { additions: known.reduce((sum, { additions }) => sum + additions, 0), deletions: known.reduce((sum, { deletions }) => sum + deletions, 0) };
}
