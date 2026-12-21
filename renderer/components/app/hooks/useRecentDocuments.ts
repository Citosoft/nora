import { useEffect, useMemo, useState } from "react";
import { noraWorkspaceClient } from "@/components/app/clients/noraWorkspaceClient";
import { recentDocuments } from "@/components/app/logic/work-home/recentDocuments";
import type { WorkspaceNoteSummary } from "@shared/types/workspace.types";

/** A workspace's most recently changed documents, read once when Home shows. An unreadable folder simply has none. */
export function useRecentDocuments(projectId: string): WorkspaceNoteSummary[] {
  const [notes, setNotes] = useState<WorkspaceNoteSummary[]>([]);
  useEffect(() => {
    let cancelled = false;
    setNotes([]);
    noraWorkspaceClient.listWorkspaceNotes(projectId).then((next) => { if (!cancelled) setNotes(next); }, () => undefined);
    return () => { cancelled = true; };
  }, [projectId]);
  return useMemo(() => recentDocuments(notes), [notes]);
}
