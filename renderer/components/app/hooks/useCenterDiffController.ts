import { useCallback, useEffect, useMemo, useState } from "react";
import { useAppRootState } from "@/components/app/context/appRootStateContext";
import { useCanonicalAppSnapshot } from "@/components/app/hooks/useAppDomainState";
import { openCenterChangeDiff, openCenterFullDiff } from "@/components/app/logic/openCenterFullDiff";
import { nextWorkspaceToolRequest } from "@/components/app/logic/workspace-navigation/toolRequests";
import type { CenterDiffControllerInput, CenterDiffOpenDeps, CenterDiffPorts, CenterDiffSource, ThreadBranchDiffTarget } from "@/components/app/types/centerDiff.types";

const WORKSPACE_DIFF: CenterDiffSource = { kind: "workspace", focus: null };

/** Owns which changes the Files-mode diff viewer shows; the sidebar opens the workspace, threads open their branch. */
export function useCenterDiffController({ fullDiffOpen, setTaskEditorState, setIsTaskBoardOpen, setIsCenterFullDiffExpanded,
  setIsCenterDiffExpanded, setActiveWorkspaceContentTab }: CenterDiffControllerInput): CenterDiffPorts {
  const [source, setSource] = useState<CenterDiffSource>(WORKSPACE_DIFF);
  const { setUiState } = useAppRootState();
  const projectId = useCanonicalAppSnapshot()?.project?.id ?? null;
  useEffect(() => { if (!fullDiffOpen) setSource(WORKSPACE_DIFF); }, [fullDiffOpen]);
  const deps = useMemo<CenterDiffOpenDeps>(() => ({ setTaskEditorState, setIsTaskBoardOpen, setIsCenterFullDiffExpanded,
    setIsCenterDiffExpanded, setActiveWorkspaceContentTab,
    revealFiles: () => {
      if (projectId) setUiState((current) => ({ ...current, workspaceToolRequest: nextWorkspaceToolRequest(current.workspaceToolRequest, projectId, "files") }));
    } }),
  [setTaskEditorState, setIsTaskBoardOpen, setIsCenterFullDiffExpanded, setIsCenterDiffExpanded, setActiveWorkspaceContentTab, projectId, setUiState]);
  const openWorkspaceDiff = useCallback(() => { setSource(WORKSPACE_DIFF); openCenterFullDiff(deps); }, [deps]);
  const openWorkspaceFileDiff = useCallback((path: string) => { setSource({ kind: "workspace", focus: { path } }); openCenterFullDiff(deps); }, [deps]);
  const openBranchDiff = useCallback((target: ThreadBranchDiffTarget) => { setSource({ kind: "branch", target }); openCenterFullDiff(deps); }, [deps]);
  const openChangeDiff = useCallback(() => openCenterChangeDiff(deps), [deps]);
  return useMemo(() => ({ source, openWorkspaceDiff, openWorkspaceFileDiff, openBranchDiff, openChangeDiff }),
    [source, openWorkspaceDiff, openWorkspaceFileDiff, openBranchDiff, openChangeDiff]);
}
