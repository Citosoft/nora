import { applyWorkThreadVisibility, buildThreadNavigation } from "@/components/app/logic/thread-workspace/navigation";
import type { ItemComputer } from "@/components/app/types/remoteRuntimes.types";
import type { WorkThreadVisibility } from "@/components/app/types/thread-workspace/navigation.types";
import type { ThreadWorkspaceSnapshot } from "@/components/app/types/thread-workspace/state.types";
import type { HomeThreadRow } from "@/components/app/types/workspace-home/home.types";

/** One computer's threads for the global home. Unsent drafts for another computer stay in its own sidebar. */
export function homeThreadRows(state: ThreadWorkspaceSnapshot, visibility: WorkThreadVisibility, computer: ItemComputer | null): HomeThreadRow[] {
  const workspaces = new Map(state.boot.workspaces.map((workspace) => [workspace.id, workspace.name]));
  const providers = new Map(state.boot.providers.map((provider) => [provider.kind, provider.label]));
  return applyWorkThreadVisibility(buildThreadNavigation(state, null, "all"), visibility)
    .filter((row) => !computer || row.target.kind === "thread")
    .map((row) => ({ ...row, key: computer ? `${computer.runtimeId}/${row.id}` : row.id, computer,
      workspaceName: workspaces.get(row.workspaceId), providerLabel: row.providerKind ? providers.get(row.providerKind) : undefined }));
}
