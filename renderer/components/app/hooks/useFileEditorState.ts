import { noraWorkspaceClient } from "@/components/app/clients/noraWorkspaceClient";
import { normalizeSnapshot } from "@/components/app/logic/appUtils";
import type { FileEditorState, FileEditorTab } from "@/components/app/types";
import type { UseFileEditorStateArgs, UseFileEditorStateResult } from "@/components/app/types/component.types";
import type { OpenWorkspaceFileEditorOptions } from "@/components/app/types/workflow.types";
import { useCanonicalAppSnapshot } from "@/components/app/hooks/useAppDomainState";
import { resolveWorkspaceFileViewKind } from "@shared/workspaceFileViewKind";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { readIpcErrorMessage } from "@/components/app/logic/ipcErrorMessage";
import { nextWorkspaceToolRequest } from "@/components/app/logic/workspace-navigation/toolRequests";
import { buildCloseDirtyFileEditorTabMessage, findFileEditorTab, resolveOpenTabAction } from "@/components/app/logic/fileEditorTabs";
import { settleFileDraft } from "@/components/app/logic/pendingFileDrafts";
import { isWorkspaceTaskMarkdownPath } from "@/components/app/logic/workspaceNoraPaths";

export function useFileEditorState({
  safely,
  setUiState,
  onOpenEditor,
  onAfterWorkspaceFileSaved
}: UseFileEditorStateArgs): UseFileEditorStateResult {
  const snapshot = useCanonicalAppSnapshot();
  const [fileEditorState, setFileEditorState] = useState<FileEditorState | null>(null);
  // Callers may hold an `openFileEditor` from an earlier render, which must still see edits made since.
  const latestState = useRef(fileEditorState);
  useLayoutEffect(() => { latestState.current = fileEditorState; }, [fileEditorState]);

  useEffect(() => {
    const currentProjectId = snapshot?.project?.id || null;
    setFileEditorState((current) => {
      if (!current) {
        return current;
      }
      if (!currentProjectId || current.tabs.some((tab) => tab.projectId !== currentProjectId)) {
        return null;
      }
      return current;
    });
  }, [snapshot?.project?.id]);

  const upsertFileEditorTab = (tab: FileEditorTab) => {
    setFileEditorState((current) => {
      const existingTabs = current?.tabs || [];
      const nextTabs = existingTabs.some((entry) => entry.path === tab.path)
        ? existingTabs.map((entry) => entry.path === tab.path ? tab : entry)
        : [...existingTabs, tab];
      return {
        activePath: tab.path,
        tabs: nextTabs
      };
    });
  };

  const showEditor = (pathName: string, options: OpenWorkspaceFileEditorOptions | undefined): void => {
    onOpenEditor();
    const projectId = snapshot?.project?.id;
    // Task files open in the Tasks tool; every other file shows in Files mode unless the caller owns the view.
    if (projectId && options?.reveal !== false && !isWorkspaceTaskMarkdownPath(pathName)) {
      setUiState((current) => ({ ...current, workspaceToolRequest: nextWorkspaceToolRequest(current.workspaceToolRequest, projectId, "files") }));
    }
  };

  const openFileEditor = async (pathName: string, options?: OpenWorkspaceFileEditorOptions): Promise<void> => {
    if (!snapshot?.project) {
      return;
    }

    const rootPath = options?.rootPath ?? snapshot.changesRoot ?? snapshot.project.rootPath;
    const openTab = findFileEditorTab(latestState.current, pathName);
    const existingTab = openTab ? settleFileDraft(openTab) : null;
    const action = resolveOpenTabAction(existingTab, rootPath);
    if (action === "focus") {
      if (options?.selectChange !== false) {
        void safely(() => noraWorkspaceClient.selectChange(pathName));
      }
      showEditor(pathName, options);
      setFileEditorState((current) => current ? { ...current, activePath: pathName } : current);
      return;
    }
    const discardMessage = action === "confirm-discard" && existingTab ? buildCloseDirtyFileEditorTabMessage(existingTab) : null;
    if (discardMessage && !window.confirm(discardMessage)) {
      return;
    }

    const prefetched = options?.prefetched;
    if (prefetched) {
      if (options.selectChange !== false) {
        void safely(() => noraWorkspaceClient.selectChange(pathName));
      }
      showEditor(pathName, options);
      upsertFileEditorTab({
        projectId: snapshot.project.id,
        path: pathName,
        rootPath,
        kind: prefetched.kind,
        content: prefetched.kind === "text" ? prefetched.content : "",
        savedContent: prefetched.kind === "text" ? prefetched.content : "",
        imageDataUrl: prefetched.kind === "image" ? prefetched.dataUrl : null,
        imageMimeType: prefetched.kind === "image" ? prefetched.mimeType : null,
        isLoading: false,
        isSaving: false,
        errorMessage: null,
        isReadOnly: options.isReadOnly === true
      });
      return;
    }

    if (options?.selectChange !== false) {
      void safely(() => noraWorkspaceClient.selectChange(pathName));
    }
    showEditor(pathName, options);

    const baseTab: FileEditorTab = {
      projectId: snapshot.project.id,
      path: pathName,
      rootPath,
      kind: resolveWorkspaceFileViewKind(pathName),
      content: "",
      savedContent: "",
      imageDataUrl: null,
      imageMimeType: null,
      isLoading: true,
      isSaving: false,
      errorMessage: null
    };
    // Files Nora cannot render get a tab that offers the OS default app instead of reading their bytes.
    if (baseTab.kind === "external") {
      upsertFileEditorTab({ ...baseTab, isLoading: false });
      return;
    }
    upsertFileEditorTab(baseTab);

    try {
      if (baseTab.kind === "image") {
        const image = await noraWorkspaceClient.readWorkspaceImageFile({
          projectId: snapshot.project.id,
          path: pathName,
          rootPath: baseTab.rootPath || undefined
        });
        upsertFileEditorTab({
          ...baseTab,
          imageDataUrl: image.dataUrl,
          imageMimeType: image.mimeType,
          isLoading: false,
          errorMessage: null
        });
      } else {
        const content = await noraWorkspaceClient.readWorkspaceFile({
          projectId: snapshot.project.id,
          path: pathName,
          rootPath: baseTab.rootPath || undefined
        });
        upsertFileEditorTab({
          ...baseTab,
          content,
          savedContent: content,
          isLoading: false,
          errorMessage: null
        });
      }
    } catch (error: unknown) {
      const message = readIpcErrorMessage(error, "Unable to open file.");
      upsertFileEditorTab({
        ...baseTab,
        isLoading: false,
        errorMessage: message
      });
    }
  };

  const saveFileEditor = async (pathName?: string): Promise<void> => {
    const targetPath = pathName ?? fileEditorState?.activePath ?? null;
    const activeTab = targetPath
      ? (fileEditorState?.tabs.find((tab) => tab.path === targetPath) ?? null)
      : null;
    if (
      !fileEditorState ||
      !activeTab ||
      activeTab.kind !== "text" ||
      activeTab.isReadOnly === true ||
      activeTab.isLoading ||
      activeTab.isSaving
    ) {
      return;
    }

    const { content } = settleFileDraft(activeTab);
    setFileEditorState((current) =>
      current
        ? {
            ...current,
            tabs: current.tabs.map((tab) =>
              tab.path === activeTab.path
                ? { ...tab, isSaving: true, errorMessage: null }
                : tab
            )
          }
        : current
    );
    try {
      const next = normalizeSnapshot(await noraWorkspaceClient.writeWorkspaceFile({
        projectId: activeTab.projectId,
        path: activeTab.path,
        rootPath: activeTab.rootPath || undefined,
        content
      }));
      setUiState((current) => ({
        ...current,
        activeErrorMessage: next.errorMessage || current.activeErrorMessage,
        snapshot: next
      }));
      setFileEditorState((current) =>
        current
          ? {
              ...current,
              tabs: current.tabs.map((tab) =>
                tab.path === activeTab.path
                  ? {
                      ...tab,
                      // Not the tab's current text: it may have been edited again while this save was running.
                      savedContent: content,
                      isSaving: false,
                      errorMessage: null
                    }
                  : tab
              )
            }
          : current
      );
      onAfterWorkspaceFileSaved?.({
        projectId: activeTab.projectId,
        path: activeTab.path
      });
    } catch (error: unknown) {
      const message = readIpcErrorMessage(error, "Unable to save file.");
      setFileEditorState((current) =>
        current
          ? {
              ...current,
              tabs: current.tabs.map((tab) =>
                tab.path === activeTab.path
                  ? {
                      ...tab,
                      isSaving: false,
                      errorMessage: message
                    }
                  : tab
              )
            }
          : current
      );
    }
  };

  return {
    fileEditorState,
    setFileEditorState,
    openFileEditor,
    saveFileEditor
  };
}
