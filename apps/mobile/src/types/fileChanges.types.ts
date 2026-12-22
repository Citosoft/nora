import type { DiffLine, DiffLineCounts } from "@shared/types/conversation/diff.types";

export interface FileChange {
  path: string;
  kind: "added" | "modified" | "deleted" | null;
  patch: string | null;
  counts: DiffLineCounts | null;
  /** Why there is no patch to show. */
  note: string | null;
}

/** One row of the diff viewer; files and their lines share one virtualised list. */
export type DiffRow =
  | { kind: "file"; key: string; change: FileChange; open: boolean }
  | { kind: "line"; key: string; line: DiffLine }
  | { kind: "note"; key: string; text: string };
