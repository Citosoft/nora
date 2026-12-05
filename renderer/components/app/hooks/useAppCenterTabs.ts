import { writeStoredForgeViewerTabsState } from "@/components/app/logic/appPersistence";
import { createForgeViewerTab, getForgeViewerTabTool } from "@/components/app/logic/forgeViewerTabs";
import { nextWorkspaceToolRequest } from "@/components/app/logic/workspace-navigation/toolRequests";
import type {
  ForgeRepoOverride,
  UseAppCenterTabsArgs,
  UseAppCenterTabsResult
} from "@/components/app/types/appCenterTabs.types";
import type { ForgeWorkItemSummary } from "@shared/appTypes";
import { useCallback, useEffect } from "react";

export function useAppCenterTabs({
  forgeViewerTabs,
  focusedForgeViewerTabId,
  setUiState,
  setActiveView,
  openWorkspaceBrowser,
  gitlabHost
}: UseAppCenterTabsArgs): UseAppCenterTabsResult {
  useEffect(() => {
    writeStoredForgeViewerTabsState({
      tabs: forgeViewerTabs,
      focusedTabId: focusedForgeViewerTabId
    });
  }, [forgeViewerTabs, focusedForgeViewerTabId]);

  const openForgeViewer = useCallback((
    projectId: string,
    kind: "pull_request" | "issue" | "workflow_run",
    number: number,
    title: string,
    repoOverride?: ForgeRepoOverride | null
  ): void => {
    setUiState((current) => {
      const nextTool = getForgeViewerTabTool(kind);
      const workspaceToolRequest = nextWorkspaceToolRequest(current.workspaceToolRequest, projectId, nextTool);
      const existingTab = current.forgeViewerTabs.find((tab) =>
        tab.projectId === projectId
        && tab.kind === kind
        && tab.number === number
        && (tab.forgeRepoFullNameOverride ?? null) === (repoOverride?.fullName ?? null)
        && (tab.forgeRepoHostOverride ?? null) === (repoOverride?.host ?? null)
      ) ?? null;
      if (existingTab) {
        return {
          ...current,
          workspaceToolRequest,
          focusedBrowserTabId: null,
          focusedForgeViewerTabId: existingTab.id
        };
      }

      const nextTab = createForgeViewerTab(projectId, kind, number, title, repoOverride);
      return {
        ...current,
        workspaceToolRequest,
        forgeViewerTabs: [...current.forgeViewerTabs, nextTab],
        focusedBrowserTabId: null,
        focusedForgeViewerTabId: nextTab.id
      };
    });
    setActiveView("main");
  }, [setActiveView, setUiState]);

  const focusForgeViewerTab = useCallback((tabId: string): void => {
    setUiState((current) => ({
      ...current,
      focusedBrowserTabId: null,
      focusedForgeViewerTabId: tabId
    }));
  }, [setUiState]);

  const closeForgeViewerTab = useCallback((tabId: string): void => {
    setUiState((current) => {
      const closingTab = current.forgeViewerTabs.find((tab) => tab.id === tabId) ?? null;
      const nextTabs = current.forgeViewerTabs.filter((tab) => tab.id !== tabId);
      const closingFocusedTab = current.focusedForgeViewerTabId === tabId;
      const nextFocusedForgeViewerTabId = closingFocusedTab
        ? (closingTab
            ? nextTabs.filter((tab) =>
                tab.projectId === closingTab.projectId
                && getForgeViewerTabTool(tab.kind) === getForgeViewerTabTool(closingTab.kind)
              ).at(-1)?.id ?? null
            : null)
        : current.focusedForgeViewerTabId;

      return {
        ...current,
        forgeViewerTabs: nextTabs,
        focusedForgeViewerTabId: nextFocusedForgeViewerTabId
      };
    });
  }, [setUiState]);

  const handleOpenWorkspaceBrowser = useCallback((projectId: string, url?: string): void => {
    setUiState((current) => ({ ...current, focusedForgeViewerTabId: null }));
    openWorkspaceBrowser(projectId, url);
  }, [openWorkspaceBrowser, setUiState]);

  const resolveGitlabForgeRepoOverride = useCallback((item: ForgeWorkItemSummary) => {
    const fullName = item.sourceRepository?.trim();
    if (!fullName) {
      return null;
    }

    const configuredHost = gitlabHost.trim();
    if (configuredHost) {
      return {
        host: configuredHost.replace(/^https?:\/\//i, "").split("/")[0] ?? configuredHost,
        fullName
      };
    }

    try {
      const host = new URL(item.webUrl).host;
      if (host) {
        return { host, fullName };
      }
    } catch {
      // Fall through to default host when URL parsing fails.
    }

    return { host: "gitlab.com", fullName };
  }, [gitlabHost]);

  return {
    openForgeViewer,
    focusForgeViewerTab,
    closeForgeViewerTab,
    handleOpenWorkspaceBrowser,
    resolveGitlabForgeRepoOverride
  };
}
