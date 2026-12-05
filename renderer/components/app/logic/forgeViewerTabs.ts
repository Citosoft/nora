import type { ForgeViewerTabState } from "@/components/app/types";
import type { ForgeWorkItemKind } from "@shared/appTypes";

/** Maps each Forge viewer tab kind to the workspace tool (and tab strip) that owns it. */
export function getForgeViewerTabTool(kind: ForgeViewerTabState["kind"]): "issues" | "merge-requests" {
  return kind === "issue" ? "issues" : "merge-requests";
}

/** Whether a Forge viewer tab belongs in the Issues or Pull/Merge Requests mode strip. */
export function matchesForgeItemModeKind(
  tabKind: ForgeViewerTabState["kind"],
  modeKind: ForgeWorkItemKind
): boolean {
  return modeKind === "issue"
    ? tabKind === "issue"
    : tabKind === "pull_request" || tabKind === "workflow_run";
}

export function createForgeViewerTab(
  projectId: string,
  kind: ForgeWorkItemKind | "workflow_run",
  number: number,
  title: string,
  repoOverride?: { host: string; fullName: string } | null
): ForgeViewerTabState {
  return {
    id: globalThis.crypto?.randomUUID?.() ?? `forge-viewer-tab-${Date.now()}`,
    projectId,
    kind,
    number,
    title: title.trim() || (kind === "workflow_run" ? `Run #${number}` : `${kind === "pull_request" ? "PR" : "Issue"} #${number}`),
    forgeRepoHostOverride: repoOverride?.host ?? null,
    forgeRepoFullNameOverride: repoOverride?.fullName ?? null
  };
}
