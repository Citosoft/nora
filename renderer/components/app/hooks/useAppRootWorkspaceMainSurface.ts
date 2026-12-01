import { useAppMainViewReset } from "@/components/app/hooks/useAppMainViewReset";
import { useAppRootFocusedSessionMainSurfaceResetEffect } from "@/components/app/hooks/useAppRootFocusedSessionMainSurfaceResetEffect";
import { useWorkspaceQuickSearchActions } from "@/components/app/hooks/useWorkspaceQuickSearchActions";
import type {
  UseAppRootWorkspaceMainSurfaceArgs,
  UseAppRootWorkspaceMainSurfaceResult
} from "@/components/app/types/useAppRootWorkspaceMainSurface.types";

export function useAppRootWorkspaceMainSurface({
  lastFocusedSessionRef,
  safely,
  setActiveView,
  setIsCenterDiffExpanded,
  setIsTaskBoardOpen,
  setIsSpecBrowserOpen,
  setIsNoteBrowserOpen,
  setTaskEditorState,
  setWorkspaceSessionActiveViewId,
  setUiState,
  openTaskEditor,
  focusWorkspaceWithRecovery,
  openWorkspaceSpec,
  openWorkspaceNote,
  openFileEditor,
  workspaceFilesRootPath
}: UseAppRootWorkspaceMainSurfaceArgs): UseAppRootWorkspaceMainSurfaceResult {
  const { resetWorkspaceMainSurface } = useAppMainViewReset({
    setActiveView,
    setIsCenterDiffExpanded,
    setIsTaskBoardOpen,
    setIsSpecBrowserOpen,
    setIsNoteBrowserOpen,
    setTaskEditorState,
    setWorkspaceSessionActiveViewId,
    setUiState
  });

  const { handleWorkspaceQuickSearchPick } = useWorkspaceQuickSearchActions({
    safely,
    resetWorkspaceMainSurface,
    openTaskEditor,
    focusWorkspaceWithRecovery,
    openWorkspaceSpec,
    openWorkspaceNote,
    openFileEditor,
    workspaceFilesRootPath
  });

  useAppRootFocusedSessionMainSurfaceResetEffect({
    lastFocusedSessionRef,
    resetWorkspaceMainSurface
  });

  return {
    resetWorkspaceMainSurface,
    handleWorkspaceQuickSearchPick
  };
}
