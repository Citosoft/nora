import type { WorkspaceNoteSummary } from "@shared/types/workspace.types";

export const RECENT_DOCUMENTS_LIMIT = 5;

/** The documents touched most recently; those with no known time come last, in title order. */
export function recentDocuments(notes: readonly WorkspaceNoteSummary[], limit = RECENT_DOCUMENTS_LIMIT): WorkspaceNoteSummary[] {
  return [...notes].sort((a, b) => (b.updatedAt ?? "").localeCompare(a.updatedAt ?? "") || a.title.localeCompare(b.title)).slice(0, limit);
}
