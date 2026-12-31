import { useMemo } from "react";
import { noraWorkspaceClient } from "@/components/app/clients/noraWorkspaceClient";
import { useCanonicalAppSnapshot } from "@/components/app/hooks/useAppDomainState";
import { useFileSearch } from "@/components/app/hooks/useFileSearch";
import type { SearchFiles, WorkspaceFileSearch } from "@/components/app/types/workspaceFiles.types";

/** Content search across the active workspace's files, run only while `enabled`. */
export function useWorkspaceFileSearch(enabled: boolean): WorkspaceFileSearch {
  const snapshot = useCanonicalAppSnapshot();
  const projectId = snapshot?.project?.id ?? null;
  const rootPath = snapshot?.changesRoot || undefined;
  const search = useMemo<SearchFiles | null>(() => enabled && projectId
    ? (query, caseSensitive) => noraWorkspaceClient.searchWorkspaceFiles({ projectId, query, rootPath, caseSensitive }) : null, [enabled, projectId, rootPath]);
  return useFileSearch(search);
}
