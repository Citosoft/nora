import { useMemo } from "react";
import { noraWorkspaceClient } from "@/components/app/clients/noraWorkspaceClient";
import { useWorkspaceRuntime } from "@/components/app/context/workspaceRuntimeContext";
import { useCanonicalAppSnapshot } from "@/components/app/hooks/useAppDomainState";
import type { ChangesPanelFilesSlice, ChangesPanelSectionFileHandlers } from "@/components/app/types/changesPanel.types";

/** The active workspace's file tree and file actions, rooted at the current checkout. */
export function useWorkspaceFilesSlice(fileHandlers: ChangesPanelSectionFileHandlers): ChangesPanelFilesSlice {
  const projectId = useCanonicalAppSnapshot()?.project?.id ?? null;
  const { workspaceFileTree, fileChangeCounts, safely } = useWorkspaceRuntime();
  return useMemo<ChangesPanelFilesSlice>(() => ({
    paths: workspaceFileTree.paths,
    directoryPaths: workspaceFileTree.directoryPaths,
    changeCounts: fileChangeCounts,
    loading: workspaceFileTree.isLoading,
    errorMessage: workspaceFileTree.errorMessage,
    onOpenFile: (pathName, options) => {
      void fileHandlers.openFileEditor(pathName, {
        selectChange: false,
        rootPath: workspaceFileTree.rootPath,
        ...options
      });
    },
    onCreateFile: fileHandlers.onCreateFile,
    onCreateDirectory: fileHandlers.onCreateDirectory,
    onImportImageToDirectory: async (directoryPath, payload) => {
      if (!projectId) {
        throw new Error("Choose a project before importing an image.");
      }
      await safely(() =>
        noraWorkspaceClient.importBrowserImageToWorkspace({
          projectId,
          rootPath: workspaceFileTree.rootPath || undefined,
          directoryPath,
          sourceUrl: payload.sourceUrl,
          data: payload.data,
          mimeType: payload.mimeType,
          suggestedFileName: payload.suggestedFileName
        })
      );
    },
    onRenameFile: fileHandlers.onRenameFile,
    onDeleteFile: fileHandlers.onDeleteFile
  }), [
    fileChangeCounts,
    fileHandlers,
    projectId,
    safely,
    workspaceFileTree.directoryPaths,
    workspaceFileTree.errorMessage,
    workspaceFileTree.isLoading,
    workspaceFileTree.paths,
    workspaceFileTree.rootPath
  ]);
}
