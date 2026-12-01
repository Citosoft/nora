import { resolveForgeDetailProvider } from "@/components/app/logic/forge-items/detail";
import { IssueDetailPanel } from "@/components/app/panels/forge-issues/IssueDetailPanel";
import type { ForgeDetailPanelProps } from "@/components/app/types/panel.types";
import { ForgeDetailLoadingShell } from "./ForgeDetailLoadingShell";
import { PullRequestDetailPanel } from "./PullRequestDetailPanel";

/** Unified v2 router for Issue and Pull/Merge Request detail views (including loading & error shells). */
export function ForgeDetailView(props: ForgeDetailPanelProps) {
  const provider = resolveForgeDetailProvider(props.detail, props.repoProvider ?? "github");

  if (!props.detail) {
    return (
      <ForgeDetailLoadingShell
        expectedKind={props.expectedKind}
        repoFullName={props.repoFullName}
        provider={provider}
        loading={props.detailLoading}
        errorMessage={props.detailErrorMessage}
        onBack={props.onBackToList}
        onRefresh={props.onRefreshDetail}
      />
    );
  }

  if (props.detail.kind === "issue") {
    return <IssueDetailPanel key={props.detail.item.id} {...props} detail={props.detail} />;
  }

  return <PullRequestDetailPanel key={props.detail.item.id} {...props} detail={props.detail} provider={provider} />;
}
