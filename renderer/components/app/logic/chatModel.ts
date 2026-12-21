import { bindingModelName, modelName } from "@shared/providers/modelName";
import { defaultNativeModelId } from "@shared/conversations/modelDefaults";
import type { ModelCatalogState } from "@/components/app/types/modelPicker.types";
import { findEffectiveBot } from "@shared/bots/catalog";
import { isNoraChat, noraChatModel } from "@shared/bots/noraChat";
import type { NativeBoot } from "@shared/ipc/types/personalizationGateway.types";
import { sameModel } from "@shared/personalization/favoriteModels";
import { nativeProviderLabel } from "./nativeProviderLabel";
import type { ChatEntry, ChatWorkThread } from "@/components/app/types/chatPanels.types";

export function configuredChatModel({ personalization, sharedBots }: Pick<NativeBoot, "personalization" | "sharedBots">,
  workspaceId: string | null, botId: string, catalog: ModelCatalogState): string | null {
  if (!isNoraChat(botId)) {
    const bot = workspaceId && findEffectiveBot(personalization.bots, workspaceId, sharedBots, botId);
    return bot ? bindingModelName(bot.binding) : null;
  }
  const preferred = noraChatModel(personalization);
  if (catalog.status !== "available") return preferred ? bindingModelName(preferred) : null;
  const selected = defaultNativeModelId(catalog.catalog, preferred);
  const model = catalog.catalog.models.find(entry => entry.id === selected) ?? catalog.catalog.models[0];
  return model ? modelName(model.id, catalog.catalog.kind, model.name) : null;
}

/** The coordinator has no answering model. Its own active task takes precedence over the default, never a parallel branch or nested worker. */
export function activeChatModel(threads: readonly ChatWorkThread[], chatId: string): string | null {
  const current = threads.find(thread => thread.parentId === chatId && !thread.branch && (thread.working || thread.waiting));
  return current ? modelName(current.model, current.providerKind) : null;
}

/** A model request is answered by the previous model. Show the saved choice until the next task uses it. */
export function pendingChatModel(boot: Pick<NativeBoot, "personalization" | "providers">, entries: readonly ChatEntry[],
  threads: ReadonlyMap<string, ChatWorkThread>): string | null {
  const selected = boot.personalization.noraChatModel;
  if (!selected) return null;
  for (let index = entries.length - 1; index >= 0; index--) {
    const entry = entries[index];
    if (entry.kind !== "message" || entry.from !== "bot" || !entry.workThreadId) continue;
    const thread = threads.get(entry.workThreadId);
    if (!thread || sameModel({ kind: thread.providerKind, instanceId: thread.instanceId, model: thread.model }, selected)) return null;
    return `${nativeProviderLabel(boot.providers, selected)} · ${modelName(selected.model)}`;
  }
  return null;
}
