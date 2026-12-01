import { NORA_PROVIDER_KIND } from "@shared/providers/providerKinds";
import type { Conversation, ProviderBinding } from "@shared/types/conversation/contracts.types";
import type { ThreadWorkspaceSnapshot } from "@/components/app/types/thread-workspace/state.types";

function isEligibleWorkspaceConversation(conversation: Conversation, environmentId: string, workspaceId: string): boolean {
  if (conversation.workspace.environmentId !== environmentId || conversation.workspace.projectId !== workspaceId) return false;
  if (conversation.direct || conversation.group || conversation.bot || conversation.parentId) return false;
  if (conversation.source?.kind === "workflow" || conversation.source?.kind === "app" || conversation.source?.kind === "worker") return false;
  return conversation.provider.kind !== NORA_PROVIDER_KIND;
}

function compareRecency(
  leftUpdatedAt: string, leftCreatedAt: string, leftId: string,
  rightUpdatedAt: string, rightCreatedAt: string, rightId: string
): number {
  return leftUpdatedAt.localeCompare(rightUpdatedAt) || leftCreatedAt.localeCompare(rightCreatedAt) || leftId.localeCompare(rightId);
}

/**
 * Returns the provider binding (provider, model, permissions, reasoning, subagent model) used by the most recent
 * workspace thread, or null when the workspace has no prior thread or its provider is no longer configured.
 */
export function previousWorkspaceProvider(
  state: Pick<ThreadWorkspaceSnapshot, "boot" | "summaries" | "layout">,
  workspaceId: string
): ProviderBinding | null {
  const { environmentId, providers } = state.boot;
  const seenIds = new Set<string>();
  let latestProvider: ProviderBinding | null = null;
  let latestUpdatedAt = "";
  let latestCreatedAt = "";
  let latestId = "";

  const consider = (id: string, updatedAt: string, createdAt: string, provider: ProviderBinding): void => {
    if (!latestProvider || compareRecency(updatedAt, createdAt, id, latestUpdatedAt, latestCreatedAt, latestId) > 0) {
      latestProvider = provider;
      latestUpdatedAt = updatedAt;
      latestCreatedAt = createdAt;
      latestId = id;
    }
  };

  for (const summary of state.summaries) {
    const { conversation } = summary;
    seenIds.add(conversation.id);
    if (!isEligibleWorkspaceConversation(conversation, environmentId, workspaceId)) continue;
    consider(conversation.id, conversation.updatedAt, conversation.createdAt, conversation.provider);
  }

  // Include a just-submitted thread document before the host summary refresh completes.
  for (const document of state.layout.documents) {
    if (document.target.kind !== "thread" || document.workspaceId !== workspaceId) continue;
    if (seenIds.has(document.target.conversationId)) continue;
    if (document.direct || document.group || document.source?.kind === "app") continue;
    if (!document.provider || document.provider.kind === NORA_PROVIDER_KIND) continue;
    consider(document.target.conversationId, document.updatedAt, document.updatedAt, document.provider);
  }

  if (!latestProvider) return null;
  const chosen: ProviderBinding = latestProvider;
  const configured = providers.some((entry) => entry.kind === chosen.kind && entry.instanceId === chosen.instanceId);
  return configured ? chosen : null;
}
