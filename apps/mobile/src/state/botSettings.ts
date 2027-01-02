import type { ProviderBinding } from "@shared/types/conversation/contracts.types";
import type { BotDefinitionsRequest } from "@shared/types/remote-access/botDefinitions.types";
import type { BotBinding, BotDefinition } from "@shared/types/bots/bots.types";
import type { RemoteBot } from "@shared/types/remote-access/runtimeApi.types";
import type { SaveRemoteBot } from "@shared/types/remote-access/management.types";
import type { BotDirectoryIntent } from "@/types/botSettings.types";

export function parseBotDirectoryIntent(create: string, workspaceId: string): BotDirectoryIntent {
  return create === "1" ? { kind: "create", workspaceId: workspaceId || null } : { kind: "list" };
}

export function newBotDraft(id: string, seed: number, workspaceId: string | null = null): SaveRemoteBot {
  return { id: `bot-${id}`, name: "", role: "", instructions: "", avatar: { seed }, revision: null,
    scope: workspaceId ? { kind: "workspace", workspaceId, storage: "private" } : { kind: "global" } };
}

export function editBotDraft(bot: BotDefinition): SaveRemoteBot {
  return { id: bot.id, name: bot.name, role: bot.role, instructions: bot.instructions, avatar: bot.avatar, revision: bot.revision, scope: bot.scope };
}

/** Sidebar bots are effective definitions: a private workspace override wins over a shared bot with the same id. */
export function findEditableBot(bots: readonly BotDefinition[], botId: string, scope: RemoteBot["scope"]): BotDefinition | null {
  const matches = bots.filter((bot) => bot.id === botId && (scope.kind === "global" ? bot.scope.kind === "global"
    : bot.scope.kind === "workspace" && bot.scope.workspaceId === scope.workspaceId));
  return matches.find((bot) => bot.scope.kind === "workspace" && bot.scope.storage === "private") ?? matches[0] ?? null;
}

/** A bot's model in the form the model sheet edits; an empty permission means the agent's own default. */
export function pickerBinding({ permissionPolicy, ...binding }: BotBinding): ProviderBinding {
  return { ...binding, permissionPolicy: permissionPolicy ?? "" };
}

/** What a choice in the sheet means for the bot. A new model of the same agent keeps the agent's default permissions. */
export function botBindingFrom(previous: BotBinding | null, { kind, instanceId, model, reasoning, permissionPolicy }: ProviderBinding): BotBinding {
  const sameAgent = previous?.kind === kind && previous.instanceId === instanceId;
  const keepsDefault = sameAgent && previous.permissionPolicy === null && previous.model !== model;
  return { kind, instanceId, model, reasoning, permissionPolicy: keepsDefault ? null : permissionPolicy || null };
}

export function sameBotBinding(left: BotBinding | null, right: BotBinding | null): boolean {
  return left === right || (!!left && !!right && left.kind === right.kind && left.instanceId === right.instanceId && left.model === right.model
    && left.reasoning === right.reasoning && left.permissionPolicy === right.permissionPolicy);
}

/** Saves a bot with a model chosen here; everything the phone does not show stays as it was. */
export function saveBotWithModel({ revision: _, ...fields }: SaveRemoteBot, existing: BotDefinition | null, binding: BotBinding): BotDefinitionsRequest {
  return { kind: "save", bot: { ...existing, ...fields, binding, revision: existing?.revision ?? 1 }, previousScope: existing?.scope ?? null, seedBootstrap: false };
}
