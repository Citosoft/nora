import { useCallback, useMemo } from "react";
import { useFileSearch } from "@/components/app/hooks/useFileSearch";
import { useRefreshWhileShown } from "@/components/app/hooks/useRefreshWhileShown";
import { activeFilePath } from "@/components/app/logic/remote-workbench/documents";
import { remoteFilesSlice } from "@/components/app/logic/remote-workbench/filesSlice";
import { SearchableFileTree } from "@/components/app/panels/files/WorkspaceFileTree";
import type { RemoteBenchProps } from "@/components/app/types/remoteWorkbench.types";
import type { SearchFiles } from "@/components/app/types/workspaceFiles.types";

/** Another computer's files in the ordinary file tree. */
export function RemoteFileTree({ remote }: RemoteBenchProps) {
  const { workspaceId, workbench, bench, online } = remote;
  const { checkoutPath } = bench;
  const refresh = useCallback(() => {
    void workbench.refreshTree(workspaceId);
    void workbench.refreshChanges(workspaceId);
  }, [workbench, workspaceId]);
  useRefreshWhileShown(online ? refresh : null);
  // Another checkout is another search.
  const search = useMemo<SearchFiles | null>(() => online ? (query, caseSensitive) => workbench.search(workspaceId, query, caseSensitive) : null,
    [workbench, workspaceId, online, checkoutPath]);
  return <div className="flex min-h-0 w-full flex-1 flex-col overflow-hidden">
    <SearchableFileTree files={remoteFilesSlice(remote)} activePath={activeFilePath(bench)} search={useFileSearch(search)} />
    {bench.tree.value?.truncated && <p className="shrink-0 border-t border-border/50 px-4 py-2 text-xs text-muted-foreground">This folder has more files than can be listed from here.</p>}
  </div>;
}
