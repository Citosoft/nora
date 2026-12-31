import { versionedModelName } from "@shared/providers/modelName";
import type { NoraAppOperations, NoraProviderModels, NoraWorkspaceInfo } from "@main/types/nora-tools/noraTools.types";
import type { NoraToolOperationOptions } from "@main/types/nora-tools/operations.types";
import type { BotConversationHost } from "@main/types/bots/conversations.types";
import type { NativeProvider } from "@shared/ipc/types/personalizationGateway.types";
import type { WorkspaceRef } from "@shared/types/conversation/contracts.types";
import type { NativeWorkspace } from "@shared/types/personalization/workspaces.types";

export function listedWorkspaces(workspaces: readonly NativeWorkspace[], currentId: string | null): NoraWorkspaceInfo[] {
  return workspaces.map((entry) => ({ id: entry.id, name: entry.name, kind: entry.kind, path: entry.workspace.path,
    branch: entry.workspace.versionControl === "git" ? entry.workspace.branch || "detached" : null, current: entry.id === currentId }));
}

/** Catalogs are checkout-scoped, so one workspace answers for every provider. */
export function readProviderModels(providers: readonly NativeProvider[], host: Pick<BotConversationHost, "catalog">, workspace: WorkspaceRef): Promise<NoraProviderModels[]> {
  return Promise.all(providers.map(async (provider) => {
    const catalog = await host.catalog(provider.kind, provider.instanceId, workspace).catch((): null => null);
    return { readOnlyCommands: catalog?.status === "available" && catalog.catalog.capabilities.readOnlyCommands === true, kind: provider.kind, instanceId: provider.instanceId, label: provider.label,
      models: catalog?.status === "available" ? catalog.catalog.models.map((model) => ({ id: model.id, name: versionedModelName(model) })) : [],
      unavailable: !catalog ? "the provider could not be reached" : catalog.status === "available" ? null : catalog.failure.message };
  }));
}

export function createAppOperations(options: NoraToolOperationOptions): NoraAppOperations {
  return {
    workspaces: ({ conversation }) => listedWorkspaces(options.boot().workspaces, conversation.workspace.projectId),
    models: ({ conversation }) => readProviderModels(options.boot().providers, options.host, conversation.workspace)
  };
}
