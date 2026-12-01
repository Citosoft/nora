import { isWorkspaceNoteMarkdownPath, isWorkspaceSpecMarkdownPath } from "@/components/app/logic/workspaceNoraPaths";
import type { WorkspaceDocumentKind } from "@/components/app/types/workspaceView.types";

export function resolveWorkspaceDocumentKindForPath(path: string): WorkspaceDocumentKind | null {
  if (isWorkspaceSpecMarkdownPath(path)) return "specs";
  if (isWorkspaceNoteMarkdownPath(path)) return "notes";
  return null;
}

export function filterWorkspaceDocuments<T extends { title: string }>(entries: readonly T[], query: string): T[] {
  const normalized = query.trim().toLocaleLowerCase();
  if (!normalized) return [...entries];
  return entries.filter((entry) => entry.title.toLocaleLowerCase().includes(normalized));
}
