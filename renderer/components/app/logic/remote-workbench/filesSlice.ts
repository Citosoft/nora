import type { ChangesPanelFilesSlice } from "@/components/app/types/changesPanel.types";
import type { RemoteWorkspaceBench } from "@/components/app/types/remoteWorkbench.types";

/** Another computer's files in the shape Nora's own file tree and dialogs use. */
export function remoteFilesSlice({ workspaceId, workbench, bench, online }: RemoteWorkspaceBench): ChangesPanelFilesSlice {
  const { value, loading, error } = bench.tree;
  const paths = value?.paths ?? [];
  return {
    paths, directoryPaths: value?.directories ?? [],
    changeCounts: Object.fromEntries((bench.changes.value?.files ?? []).map(({ path, additions, deletions }) => [path, { additions, deletions }])),
    // Files already listed stay while they are read again.
    loading: !value && (loading || !error), errorMessage: online ? error : null,
    onOpenFile: (path) => workbench.openFile(workspaceId, path),
    async onImportImageToDirectory() { throw new Error("Images cannot be dropped onto another computer yet."); },
    onCreateFile: (path) => workbench.createFile(workspaceId, path),
    onCreateDirectory: (path) => workbench.createDirectory(workspaceId, path),
    onRenameFile: (from, to) => workbench.renameFile(workspaceId, from, to),
    onDeleteFile: (path) => workbench.deleteFile(workspaceId, path)
  };
}
