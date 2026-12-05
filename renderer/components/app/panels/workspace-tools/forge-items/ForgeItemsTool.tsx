import { CircleDot, GitPullRequest, LoaderCircle, Settings } from "lucide-react";
import {
  useWorkspaceSessionPanelActions,
  useWorkspaceSessionPanelData
} from "@/components/app/context/workspaceSessionPanelContext";
import { useCanonicalAppSnapshot } from "@/components/app/hooks/useAppDomainState";
import { useSessionCenterPorts } from "@/components/app/hooks/useSessionCenterPorts";
import { useWorkspaceNavigation } from "@/components/app/hooks/useWorkspaceNavigation";
import { matchesForgeItemModeKind } from "@/components/app/logic/forgeViewerTabs";
import type { ForgeItemsToolProps } from "@/components/app/types/forge-items/list.types";
import { Button } from "@/components/ui/button";
import { ForgeDetailPanel } from "@/components/app/panels/ForgePanel";
import { ForgeOverviewError } from "@/components/app/panels/ForgeOverviewError";
import { WorkflowRunPanel } from "@/components/app/panels/workflow-run/WorkflowRunPanel";
import { ForgeItemsHub } from "./ForgeItemsHub";

export function ForgeItemsTool({ workspace, kind }: ForgeItemsToolProps) {
  const { forgeItems, resolvedTheme } = useSessionCenterPorts();
  const snapshot = useCanonicalAppSnapshot();
  const sessionData = useWorkspaceSessionPanelData();
  const sessionActions = useWorkspaceSessionPanelActions();
  const { closeTool } = useWorkspaceNavigation();

  const current = workspace.project.id === forgeItems.projectId;
  const overview = current ? forgeItems.overview : null;
  const loading = !current || forgeItems.loading || !overview;
  const issues = kind === "issue";
  const noun = issues ? "issues" : "requests";
  const Icon = issues ? CircleDot : GitPullRequest;
  const error = overview?.errorMessage;

  const activeTab = sessionData.forgeViewerTab?.projectId === workspace.project.id
    && matchesForgeItemModeKind(sessionData.forgeViewerTab.kind, kind)
    ? sessionData.forgeViewerTab : null;

  if (activeTab) {
    if (activeTab.kind === "workflow_run") {
      return (
        <div className="flex h-full min-h-0 min-w-0 flex-col">
          <WorkflowRunPanel
            key={`${activeTab.projectId}:${activeTab.number}`}
            projectId={activeTab.projectId}
            runId={activeTab.number}
            repoFullName={overview?.repo?.fullName ?? null}
            provider={overview?.repo?.provider ?? "github"}
            onBack={forgeItems.showList}
            onOpenUrl={sessionActions.onOpenForgeUrl}
          />
        </div>
      );
    }
    return (
      <div className="flex h-full min-h-0 min-w-0 flex-col">
        <ForgeDetailPanel
          expectedKind={kind}
          detail={sessionData.forgeDetail}
          detailLoading={sessionData.forgeDetailLoading}
          detailErrorMessage={sessionData.forgeDetailErrorMessage}
          actionLoading={sessionData.forgeActionLoading}
          commentLoading={sessionData.forgeCommentLoading}
          onOpenUrl={sessionActions.onOpenForgeUrl}
          onOpenInViewer={null}
          onBackToList={forgeItems.showList}
          onRefreshDetail={sessionActions.onRefreshForgeItem}
          onAction={sessionActions.onForgeAction}
          onCommentSubmit={sessionActions.onForgeCommentSubmit}
          onStartIssueThread={async () => {
            closeTool();
            await sessionActions.onStartIssueThread();
          }}
          onSpawnReviewAgent={async (toolId, selections, targetMode) => {
            closeTool();
            await sessionActions.onSpawnReviewAgent(toolId, selections, targetMode);
          }}
          resolvedTheme={resolvedTheme}
          tools={snapshot?.agentCatalog ?? []}
          repoFullName={overview?.repo?.fullName ?? null}
          repoProvider={overview?.repo?.provider ?? "github"}
        />
      </div>
    );
  }

  if (loading && !overview?.repo) {
    return (
      <section aria-label={`${issues ? "Issues" : "Requests"} for ${workspace.project.name}`} className="flex h-full min-h-0 flex-col items-center justify-center bg-background p-8">
        <div role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
          <LoaderCircle className="size-4 motion-safe:animate-spin" aria-hidden="true" />
          Loading workspace {noun}…
        </div>
      </section>
    );
  }

  if (error) {
    return (
      <section aria-label={`${issues ? "Issues" : "Requests"} for ${workspace.project.name}`} className="flex h-full min-h-0 flex-col bg-background p-6">
        <div className="mx-auto w-full max-w-2xl pt-10">
          <ForgeOverviewError
            message={error}
            reconnectProvider={overview?.reconnectProvider ?? null}
            isLoading={loading}
            layout="page"
            onRetry={forgeItems.refresh}
            onReconnect={forgeItems.reconnect}
            onOpenIntegrations={forgeItems.openIntegrations}
          />
        </div>
      </section>
    );
  }

  if (!overview?.repo) {
    return (
      <section aria-label={`${issues ? "Issues" : "Requests"} for ${workspace.project.name}`} className="flex h-full min-h-0 flex-col items-center justify-center bg-background p-6">
        <div className="w-full max-w-md rounded-xl border border-dashed border-border p-8 text-center">
          <Icon className="mx-auto size-8 text-muted-foreground" aria-hidden="true" />
          <h2 className="mt-4 text-base font-medium">Connect this repository</h2>
          <p className="mx-auto mt-2 text-sm text-muted-foreground">
            Use a GitHub or GitLab remote and connect the matching account in Integrations to see this workspace’s {noun}.
          </p>
          <Button type="button" variant="outline" size="sm" className="mt-5 gap-1.5" onClick={forgeItems.openIntegrations}>
            <Settings className="size-3.5" aria-hidden="true" />
            Open integrations
          </Button>
        </div>
      </section>
    );
  }

  const openTabs = sessionData.forgeViewerTabs.filter(
    (tab) => tab.projectId === workspace.project.id && matchesForgeItemModeKind(tab.kind, kind)
  );

  return (
    <ForgeItemsHub
      workspace={workspace}
      kind={kind}
      overview={overview}
      repo={overview.repo}
      openTabs={openTabs}
      loading={loading}
      onRefresh={forgeItems.refresh}
      onOpenItem={(item) => forgeItems.open(workspace.project.id, kind, item)}
      onOpenRelatedItem={(targetKind, item) => forgeItems.open(workspace.project.id, targetKind, item)}
      onFocusTab={sessionActions.onFocusForgeViewerTab}
      onOpenUrl={sessionActions.onOpenForgeUrl}
      onOpenRun={sessionActions.onOpenForgeWorkflowRun}
      onCreatePullRequest={forgeItems.openCreatePullRequest}
      onCreateIssue={forgeItems.openCreateIssue}
    />
  );
}
