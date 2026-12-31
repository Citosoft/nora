import { NORA_BOT_ID } from "@shared/bots/catalog";
import { sameBotScope } from "@shared/bots/settingsMutations";
import { botDefinitionsRequestSchema, botDefinitionsResponseSchema } from "@shared/remote-access/botDefinitions";
import type { BotBinding, BotDefinition, BotScope } from "@shared/types/bots/bots.types";
import type { NativeBoot } from "@shared/ipc/types/personalizationGateway.types";
import type { BotDefinitionsRequest } from "@shared/types/remote-access/botDefinitions.types";
import type { RemoteIdentity } from "@main/types/remote-access/auth.types";
import type { RuntimeApiOptions } from "@main/types/remote-access/http/runtime.types";
import { recordRemoteAction } from "./audit";
import { RuntimeFailure } from "./failure";
import { managedBots } from "./management";

function botAt(boot: NativeBoot, scope: BotScope, botId: string): BotDefinition | null {
  return managedBots(boot).find((bot) => bot.id === botId && sameBotScope(bot.scope, scope)) ?? null;
}

const sameBinding = (left: BotBinding | undefined, right: BotBinding): boolean => !!left && left.kind === right.kind && left.instanceId === right.instanceId
  && left.model === right.model && left.permissionPolicy === right.permissionPolicy;

/** The editor chose from this computer's own catalog, so this only catches a choice that has since gone. A signed-out agent can still be kept. */
async function checkBinding(options: RuntimeApiOptions, boot: NativeBoot, binding: BotBinding, scope: BotScope): Promise<void> {
  if (!boot.providers.some((entry) => entry.kind === binding.kind && entry.instanceId === binding.instanceId)) {
    throw new RuntimeFailure("invalid", "This agent is not set up on this computer. Choose another one for this bot.");
  }
  const workspace = boot.workspaces.find((entry) => scope.kind === "global" || entry.id === scope.workspaceId);
  const result = workspace && await options.host.catalog(binding.kind, binding.instanceId, workspace.workspace);
  if (!result || result.status !== "available" || result.catalog.authentication === "required") return;
  const { models, policies } = result.catalog;
  if (models.length && !models.some((entry) => entry.id === binding.model)) throw new RuntimeFailure("invalid", "This model is not available on this computer. Choose another one for this bot.");
  if (binding.permissionPolicy !== null && !policies.some((entry) => entry.id === binding.permissionPolicy)) {
    throw new RuntimeFailure("invalid", "This permission setting is not available on this computer. Choose another one for this bot.");
  }
}

async function applyChange(options: RuntimeApiOptions, management: NonNullable<RuntimeApiOptions["management"]>, request: BotDefinitionsRequest): Promise<void> {
  const boot = options.boot();
  if (request.kind === "delete") {
    if (!botAt(boot, request.scope, request.botId)) throw new RuntimeFailure("not-found", "This bot was already removed.");
    await management.request({ kind: "delete-bot", botId: request.botId, scope: request.scope });
    return;
  }
  const { bot, previousScope } = request;
  if (bot.id === NORA_BOT_ID) throw new RuntimeFailure("invalid", "This bot id is reserved.");
  const { scope } = bot;
  if (scope.kind === "workspace" && !boot.workspaces.some((entry) => entry.id === scope.workspaceId)) throw new RuntimeFailure("invalid", "Choose an available workspace on this computer.");
  const existing = previousScope ? botAt(boot, previousScope, bot.id) : null;
  if (previousScope ? existing?.revision !== bot.revision : botAt(boot, scope, bot.id)) {
    throw new RuntimeFailure("conflict", "This bot was changed or removed on this computer. Close the editor and try again.");
  }
  const saved = existing ? [existing.binding, existing.fallbackBinding, existing.routineBinding] : [];
  for (const binding of [bot.binding, bot.fallbackBinding, bot.routineBinding]) {
    if (binding && !saved.some((entry) => sameBinding(entry, binding))) await checkBinding(options, boot, binding, scope);
  }
  await management.request({ kind: "save-bot", bot, previousScope,
    ...(previousScope ? { expectedRevision: bot.revision } : request.seedBootstrap ? { seedBootstrap: true } : {}),
    ...(request.initialRoutines?.length ? { initialRoutines: request.initialRoutines } : {}) });
}

export async function handleBotDefinitionsRequest(options: RuntimeApiOptions, body: unknown, identity: RemoteIdentity): Promise<Response> {
  const { management } = options;
  if (!management) throw new RuntimeFailure("unavailable", "Update Nora on this computer to manage its bots.");
  const request = botDefinitionsRequestSchema.parse(body);
  await recordRemoteAction(options, identity, { action: "change-bot", conversationId: null, targetId: request.kind === "save" ? request.bot.id : request.botId },
    () => applyChange(options, management, request));
  return Response.json(botDefinitionsResponseSchema.parse({ done: true }));
}
