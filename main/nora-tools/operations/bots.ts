import { randomInt } from "node:crypto";
import { effectiveBots, findEffectiveBot, knownBotIds, newBotId } from "@shared/bots/catalog";
import type { BotAvatar, BotBinding, BotDefinition, BotScope } from "@shared/types/bots/bots.types";
import type { WorkspaceRef } from "@shared/types/conversation/contracts.types";
import type { BotAvatarInput, BotModelInput, BotRuntimeInput, NoraBotOperations } from "@main/types/nora-tools/noraTools.types";
import type { NoraToolOperationOptions } from "@main/types/nora-tools/operations.types";
import { resolveBotBinding } from "./botBinding";

const AVATAR_SEED_LIMIT = 2_147_483_646;

function withAvatarParts(avatar: BotAvatar, input: BotAvatarInput): BotAvatar {
  return { ...avatar, ...(input.shape ? { shape: input.shape } : {}), ...(input.colour ? { palette: input.colour } : {}), ...(input.eyes ? { eyes: input.eyes } : {}) };
}

/** Resolves an optional extra model choice: omitted keeps `current`, null clears it, a provider/model starts from `current` or the primary binding. */
async function extraBinding(input: BotModelInput | null | undefined, current: BotBinding | undefined, primary: BotBinding, workspace: WorkspaceRef,
  options: NoraToolOperationOptions): Promise<BotBinding | undefined> {
  if (input === undefined) return current;
  if (input === null) return undefined;
  if (!input.provider && !input.model) throw new Error("Pass a provider, a model or both for this model choice, or null to remove it.");
  return resolveBotBinding(input, current ?? primary, workspace, options);
}

/** The bot's fallback model, routine model and guardrails after applying `input` to `existing`. */
async function runtimeFields(input: BotRuntimeInput, existing: Pick<BotDefinition, "fallbackBinding" | "routineBinding" | "guardrails">, primary: BotBinding,
  workspace: WorkspaceRef, options: NoraToolOperationOptions): Promise<Pick<BotDefinition, "fallbackBinding" | "routineBinding" | "guardrails">> {
  const fallbackBinding = await extraBinding(input.fallbackModel, existing.fallbackBinding, primary, workspace, options);
  const routineBinding = await extraBinding(input.routineModel, existing.routineBinding, primary, workspace, options);
  const guardrails = input.guardrails === undefined ? existing.guardrails : input.guardrails ?? undefined;
  return { ...(fallbackBinding ? { fallbackBinding } : {}), ...(routineBinding ? { routineBinding } : {}), ...(guardrails ? { guardrails } : {}) };
}

/** Drops the optional runtime fields so a cleared one does not survive a spread of the existing definition. */
function withoutRuntimeFields(bot: BotDefinition): BotDefinition {
  const { fallbackBinding: _fallback, routineBinding: _routine, guardrails: _guardrails, ...rest } = bot;
  return rest;
}

export function createBotOperations(options: NoraToolOperationOptions): NoraBotOperations {
  return {
    list({ conversation }) {
      const boot = options.boot();
      return effectiveBots(boot.personalization.bots, conversation.workspace.projectId, boot.sharedBots);
    },
    async create(input, { conversation }) {
      const boot = options.boot();
      const workspaceId = conversation.workspace.projectId;
      const scope: BotScope = input.availability === "workspace"
        ? { kind: "workspace", workspaceId, storage: input.sharing ?? "private" } : { kind: "global" };
      if (scope.kind === "workspace" && !boot.workspaces.some((entry) => entry.id === workspaceId)) throw new Error("This thread's workspace is not registered in Nora.");
      const thread = conversation.provider;
      const binding = await resolveBotBinding(input, { kind: thread.kind, instanceId: thread.instanceId, model: thread.model, reasoning: thread.reasoning, permissionPolicy: null },
        conversation.workspace, options);
      const bot: BotDefinition = {
        id: newBotId(input.name, knownBotIds(boot.personalization.bots, workspaceId, boot.sharedBots)),
        name: input.name, role: input.role ?? "", instructions: input.instructions ?? "",
        binding,
        ...await runtimeFields(input, {}, binding, conversation.workspace, options),
        avatar: withAvatarParts({ seed: randomInt(AVATAR_SEED_LIMIT) }, input),
        ...(input.connectorIds?.length ? { connectorIds: [...input.connectorIds] } : {}),
        scope, revision: 1
      };
      await options.saveBot(bot, null);
      return bot;
    },
    async update(input, { conversation }) {
      const boot = options.boot();
      const existing = findEffectiveBot(boot.personalization.bots, conversation.workspace.projectId, boot.sharedBots, input.id);
      if (!existing) throw new Error(`No bot with id "${input.id}" is available in this workspace. Call list_bots for the ids.`);
      const binding = await resolveBotBinding(input, existing.binding, conversation.workspace, options);
      const bot: BotDefinition = { ...withoutRuntimeFields(existing),
        ...(input.name !== undefined ? { name: input.name } : {}), ...(input.role !== undefined ? { role: input.role } : {}),
        ...(input.instructions !== undefined ? { instructions: input.instructions } : {}),
        ...(input.connectorIds !== undefined ? { connectorIds: [...input.connectorIds] } : {}),
        binding,
        ...await runtimeFields(input, existing, binding, conversation.workspace, options),
        avatar: withAvatarParts(existing.avatar, input) };
      await options.saveBot(bot, existing.scope);
      // The main process assigns revisions; report the saved definition rather than the request.
      const after = options.boot();
      return findEffectiveBot(after.personalization.bots, conversation.workspace.projectId, after.sharedBots, input.id) ?? bot;
    }
  };
}
