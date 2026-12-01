import { noraIntegrationClient } from "@/components/app/clients/noraIntegrationClient";
import { readIpcErrorMessage } from "@/components/app/logic/ipcErrorMessage";
import { getChangesCheckoutBranch } from "@/components/app/logic/changesCheckoutOptions";
import { readWorkspaceScopedValue } from "@/components/app/logic/workspaceScopedValue";
import type { UseForgeIntegrationArgs, UseForgeIntegrationResult } from "@/components/app/types/appHooks.types";
import type {
  ForgeAddCommentPayload,
  ForgeBranchPullRequestStatus,
  ForgeOverview,
  ForgeRequestOptions,
  ForgeWorkItemAction,
  ForgeWorkItemDetail,
  ForgeWorkItemKind
} from "@shared/appTypes";
import { useCanonicalAppSnapshot } from "@/components/app/hooks/useAppDomainState";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createEmptyForgeOverview } from "@shared/forgeOverview";

/** IPC-level failure (main never answered); provider failures arrive inside the overview itself. */
const FORGE_OVERVIEW_LOAD_ERROR = "Couldn't load repository activity. Try again later.";

export function useForgeIntegration({
  githubToken,
  gitlabToken,
  gitlabHost,
  updateGithubToken,
  updateGitlabToken,
  updateVercelToken,
  updateGithubAccountLabel,
  updateGitlabAccountLabel,
  updateVercelAccountLabel,
  statusBar,
  captureError,
  setActiveChangesPanelTab,
  setIsCreatePullRequestDialogOpen
}: UseForgeIntegrationArgs): UseForgeIntegrationResult {
  const snapshot = useCanonicalAppSnapshot();
  const activeProjectId = snapshot?.project?.id ?? null;
  const [forgeOverviewEntry, setForgeOverviewEntry] = useState<{ scopeKey: string; value: ForgeOverview } | null>(null);
  const forgeOverview = readWorkspaceScopedValue(forgeOverviewEntry, activeProjectId);
  const [forgeBranchPullRequestStatus, setForgeBranchPullRequestStatus] = useState<ForgeBranchPullRequestStatus | null>(null);
  const [isLoadingForgeOverview, setIsLoadingForgeOverview] = useState(false);
  const [forgeWorkItemDetail, setForgeWorkItemDetail] = useState<ForgeWorkItemDetail | null>(null);
  const [isLoadingForgeWorkItemDetail, setIsLoadingForgeWorkItemDetail] = useState(false);
  const [forgeWorkItemDetailErrorMessage, setForgeWorkItemDetailErrorMessage] = useState<string | null>(null);
  const [isPerformingForgeWorkItemAction, setIsPerformingForgeWorkItemAction] = useState(false);
  const [isPostingForgeWorkItemComment, setIsPostingForgeWorkItemComment] = useState(false);
  const forgeWorkItemRepoOverrideRef = useRef<{ host: string; fullName: string } | null>(null);
  const activeBranch = snapshot ? getChangesCheckoutBranch(snapshot) : "";

  const setForgeWorkItemRepoOverrideValue = useCallback((next: { host: string; fullName: string } | null): void => {
    const current = forgeWorkItemRepoOverrideRef.current;
    const isSame =
      current?.host === next?.host &&
      current?.fullName === next?.fullName;
    if (isSame) {
      return;
    }
    forgeWorkItemRepoOverrideRef.current = next;
  }, []);

  const requestOptions = useMemo<ForgeRequestOptions>(
    () => ({ githubToken, gitlabToken, gitlabHost }),
    [githubToken, gitlabToken, gitlabHost]
  );

  /** Options for work-item calls, targeting the repo the open item came from (e.g. a GitLab MR from another project). */
  const readWorkItemRequestOptions = useCallback((repoOverride = forgeWorkItemRepoOverrideRef.current): ForgeRequestOptions => ({
    ...requestOptions,
    forgeRepoHostOverride: repoOverride?.host ?? null,
    forgeRepoFullNameOverride: repoOverride?.fullName ?? null
  }), [requestOptions]);

  /** Never rejects: an IPC failure becomes an overview carrying a user-facing error. */
  const loadForgeOverview = useCallback((projectId: string): Promise<ForgeOverview> =>
    noraIntegrationClient.getForgeOverview(projectId, requestOptions)
      .catch(() => createEmptyForgeOverview({ errorMessage: FORGE_OVERVIEW_LOAD_ERROR })), [requestOptions]);

  const reloadForgeOverview = useCallback(async (projectId: string): Promise<void> => {
    const nextOverview = await loadForgeOverview(projectId);
    setForgeOverviewEntry({ scopeKey: projectId, value: nextOverview });
  }, [loadForgeOverview]);

  useEffect(() => {
    const projectId = snapshot?.project?.id ?? null;
    if (!projectId) {
      setForgeOverviewEntry(null);
      setForgeBranchPullRequestStatus(null);
      setIsLoadingForgeOverview(false);
      setForgeWorkItemDetail(null);
      setForgeWorkItemRepoOverrideValue(null);
      setIsLoadingForgeWorkItemDetail(false);
      setForgeWorkItemDetailErrorMessage(null);
      return;
    }

    let mounted = true;
    setIsLoadingForgeOverview(true);
    void loadForgeOverview(projectId).then((nextOverview) => {
      if (!mounted) {
        return;
      }
      setForgeOverviewEntry({ scopeKey: projectId, value: nextOverview });
      setIsLoadingForgeOverview(false);
      setForgeWorkItemDetail(null);
      setForgeWorkItemRepoOverrideValue(null);
      setForgeWorkItemDetailErrorMessage(null);
    });

    return () => {
      mounted = false;
    };
  }, [snapshot?.project?.id, loadForgeOverview, setForgeWorkItemRepoOverrideValue]);

  useEffect(() => {
    const projectId = snapshot?.project?.id ?? null;
    const branch = activeBranch.trim();
    if (!projectId || !branch || forgeOverview?.repo?.provider !== "github") {
      setForgeBranchPullRequestStatus(null);
      return;
    }

    let mounted = true;
    noraIntegrationClient.getForgeBranchPullRequestStatus(projectId, branch, requestOptions).then((nextStatus) => {
      if (!mounted) {
        return;
      }
      setForgeBranchPullRequestStatus(nextStatus);
    }).catch(() => {
      if (!mounted) {
        return;
      }
      setForgeBranchPullRequestStatus(null);
    });

    return () => {
      mounted = false;
    };
  }, [snapshot?.project?.id, activeBranch, forgeOverview, requestOptions]);

  const connectForgeAccount = useCallback(async (provider: "github" | "gitlab" | "vercel"): Promise<void> => {
    const providerLabel = provider === "github" ? "GitHub" : provider === "gitlab" ? "GitLab" : "Vercel";
    const statusId = statusBar.beginStatus(`Connecting ${providerLabel}`, true);
    try {
      const result = await noraIntegrationClient.startForgeOAuth(provider);
      if (result.provider === "github") {
        updateGithubToken(result.accessToken);
        updateGithubAccountLabel(result.accountLabel);
      } else if (result.provider === "gitlab") {
        updateGitlabToken(result.accessToken);
        updateGitlabAccountLabel(result.accountLabel);
      } else {
        updateVercelToken(result.accessToken);
        updateVercelAccountLabel(result.accountLabel);
      }
    } catch (error: unknown) {
      captureError(error);
    } finally {
      statusBar.endStatus(statusId);
    }
  }, [captureError, statusBar, updateGithubAccountLabel, updateGithubToken, updateGitlabAccountLabel, updateGitlabToken, updateVercelAccountLabel, updateVercelToken]);

  const refreshForgeOverview = useCallback((): void => {
    if (!snapshot?.project) {
      return;
    }
    const projectId = snapshot.project.id;
    setForgeWorkItemDetail(null);
    setForgeWorkItemDetailErrorMessage(null);
    setIsLoadingForgeOverview(true);
    void reloadForgeOverview(projectId).then(() => setIsLoadingForgeOverview(false));
  }, [snapshot?.project, reloadForgeOverview]);

  const loadForgeWorkItemDetail = useCallback(async (
    kind: ForgeWorkItemKind,
    number: number,
    repoOverride?: { host: string; fullName: string } | null
  ): Promise<void> => {
    if (!snapshot?.project) {
      return;
    }

    const nextRepoOverride = repoOverride === undefined ? forgeWorkItemRepoOverrideRef.current : (repoOverride ?? null);
    setForgeWorkItemRepoOverrideValue(nextRepoOverride);
    setIsLoadingForgeWorkItemDetail(true);
    setForgeWorkItemDetailErrorMessage(null);
    try {
      const nextDetail = await noraIntegrationClient.getForgeWorkItemDetail(
        snapshot.project.id,
        kind,
        number,
        readWorkItemRequestOptions(nextRepoOverride)
      );
      setForgeWorkItemDetail(nextDetail);
    } catch (error: unknown) {
      setForgeWorkItemDetailErrorMessage(readIpcErrorMessage(error, "Unable to load item details."));
    } finally {
      setIsLoadingForgeWorkItemDetail(false);
    }
  }, [snapshot?.project, readWorkItemRequestOptions, setForgeWorkItemRepoOverrideValue]);

  const performForgeWorkItemAction = useCallback(async (action: ForgeWorkItemAction): Promise<void> => {
    if (!snapshot?.project || !forgeWorkItemDetail) {
      return;
    }

    setIsPerformingForgeWorkItemAction(true);
    setForgeWorkItemDetailErrorMessage(null);
    try {
      const nextDetail = await noraIntegrationClient.performForgeWorkItemAction(
        snapshot.project.id,
        forgeWorkItemDetail.kind,
        forgeWorkItemDetail.item.number,
        action,
        readWorkItemRequestOptions()
      );
      setForgeWorkItemDetail(nextDetail);
      await reloadForgeOverview(snapshot.project.id);
    } catch (error: unknown) {
      setForgeWorkItemDetailErrorMessage(readIpcErrorMessage(error, "Unable to update item."));
    } finally {
      setIsPerformingForgeWorkItemAction(false);
    }
  }, [snapshot?.project, forgeWorkItemDetail, readWorkItemRequestOptions, reloadForgeOverview]);

  const addForgeWorkItemComment = useCallback(async (payload: ForgeAddCommentPayload): Promise<void> => {
    if (!snapshot?.project || !forgeWorkItemDetail) {
      return;
    }

    setIsPostingForgeWorkItemComment(true);
    setForgeWorkItemDetailErrorMessage(null);
    try {
      const nextDetail = await noraIntegrationClient.addForgeWorkItemComment(
        snapshot.project.id,
        forgeWorkItemDetail.kind,
        forgeWorkItemDetail.item.number,
        payload,
        readWorkItemRequestOptions()
      );
      setForgeWorkItemDetail(nextDetail);
      await reloadForgeOverview(snapshot.project.id);
    } catch (error: unknown) {
      setForgeWorkItemDetailErrorMessage(readIpcErrorMessage(error, "Unable to add comment."));
    } finally {
      setIsPostingForgeWorkItemComment(false);
    }
  }, [snapshot?.project, forgeWorkItemDetail, readWorkItemRequestOptions, reloadForgeOverview]);

  const handleCreateForgePullRequest = useCallback(async (payload: { title: string; body: string; sourceBranch: string; baseBranch: string }): Promise<void> => {
    if (!snapshot?.project) {
      throw new Error("Choose a project before creating a pull request.");
    }

    const statusId = statusBar.beginStatus("Creating pull request", true);
    let detail = null;
    try {
      detail = await noraIntegrationClient.createForgePullRequest(snapshot.project.id, payload, requestOptions);
    } catch (error: unknown) {
      throw new Error(readIpcErrorMessage(error, "Unable to create pull request."));
    } finally {
      statusBar.endStatus(statusId);
    }

    if (!detail) {
      throw new Error("Unable to create pull request.");
    }

    setIsCreatePullRequestDialogOpen(false);
    setActiveChangesPanelTab("forge");
    setForgeWorkItemDetail(detail);
    setForgeWorkItemRepoOverrideValue(null);
    setForgeWorkItemDetailErrorMessage(null);
    await reloadForgeOverview(snapshot.project.id);
  }, [snapshot?.project, statusBar, requestOptions, reloadForgeOverview, setIsCreatePullRequestDialogOpen, setActiveChangesPanelTab, setForgeWorkItemRepoOverrideValue]);

  return {
    forgeOverview,
    forgeBranchPullRequestStatus,
    isLoadingForgeOverview,
    forgeWorkItemDetail,
    isLoadingForgeWorkItemDetail,
    forgeWorkItemDetailErrorMessage,
    isPerformingForgeWorkItemAction,
    isPostingForgeWorkItemComment,
    connectForgeAccount,
    refreshForgeOverview,
    loadForgeWorkItemDetail,
    performForgeWorkItemAction,
    addForgeWorkItemComment,
    handleCreateForgePullRequest,
    setForgeWorkItemDetail,
    setForgeWorkItemDetailErrorMessage
  };
}
