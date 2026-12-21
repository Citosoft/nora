import { NORA_BOT_ID } from "@shared/bots/catalog";
import { findChatBot } from "@shared/bots/noraChat";
import { describeRoutineWhen } from "@shared/bots/routines/describe";
import { localTimezone } from "@shared/bots/routines/schedule";
import type { Routine, RoutineInput } from "@shared/types/bots/routines.types";
import type {
  CreateNoraRoutineInput,
  NoraRoutineInfo,
  NoraRoutineOperations,
  NoraToolContext,
  UpdateNoraRoutineInput
} from "@main/types/nora-tools/noraTools.types";
import type { NoraToolOperationOptions } from "@main/types/nora-tools/operations.types";

function unavailable(): never {
  throw new Error("Bot routines are unavailable in this environment.");
}

/** The model-facing view of a routine; `routineName` names a chained routine's source. */
export function toRoutineInfo(routine: Routine, routineName: (id: string) => string | null = () => null): NoraRoutineInfo {
  return {
    id: routine.id,
    botId: routine.botId,
    name: routine.name,
    instruction: routine.instruction,
    active: routine.active,
    timezone: routine.timezone,
    schedule: describeRoutineWhen(routine, routineName),
    workspaceId: routine.workspaceId,
    runIn: routine.runIn,
    missedPolicy: routine.missedPolicy,
    ...(routine.quietWhenOk ? { quietWhenOk: true } : {}),
    ...(routine.useHeartbeatFile ? { useHeartbeatFile: true } : {}),
    ...(routine.autoPausedReason ? { autoPausedReason: routine.autoPausedReason } : {}),
    nextRunAt: routine.nextRunAt
  };
}

export function formatRoutineList(routines: readonly NoraRoutineInfo[]): string {
  if (!routines.length) return "No routines yet.";
  return routines.map((routine) => {
    const details = [
      `id ${routine.id}`,
      routine.active ? "active" : "paused",
      routine.schedule,
      `timezone ${routine.timezone}`,
      `run in ${routine.runIn}`,
      `missed ${routine.missedPolicy}`,
      ...(routine.quietWhenOk ? ["quiet on HEARTBEAT_OK"] : []),
      ...(routine.useHeartbeatFile ? ["uses HEARTBEAT.md"] : []),
      ...(routine.autoPausedReason ? [routine.autoPausedReason] : []),
      routine.nextRunAt ? `next ${routine.nextRunAt}` : "no next run",
      `workspace ${routine.workspaceId}`
    ];
    return `- ${routine.name} (${details.join("; ")})`;
  }).join("\n");
}

const nameIn = (routines: readonly Routine[]) => (id: string): string | null => routines.find((routine) => routine.id === id)?.name ?? null;

function resolveBotId(botId: string | undefined, context: NoraToolContext, mutating = false): string {
  if (context.audience === "bot" && context.conversation.bot) {
    if (mutating && context.conversation.bot.capabilities?.canManageRoutines === false) {
      throw new Error("This bot is not configured to manage its own routines.");
    }
    if (botId && botId !== context.conversation.bot.botId) {
      throw new Error("A bot can only view or manage its own routines.");
    }
    return context.conversation.bot.botId;
  }
  // Nora's own threads schedule on Nora unless they name a bot.
  return botId ?? NORA_BOT_ID;
}

function requireBot(options: NoraToolOperationOptions, botId: string, context: NoraToolContext) {
  const boot = options.boot();
  const bot = findChatBot(boot.personalization.bots, context.conversation.workspace.projectId, boot.sharedBots, botId);
  if (!bot) throw new Error(`No bot with id "${botId}" is available in this workspace. Call list_bots for the ids.`);
  return bot;
}

function resolveWorkspaceId(
  options: NoraToolOperationOptions,
  bot: ReturnType<typeof requireBot>,
  context: NoraToolContext,
  requested: string | undefined
): string {
  const workspaceId = bot.scope.kind === "workspace"
    ? bot.scope.workspaceId
    : (requested ?? context.conversation.workspace.projectId);
  if (!options.boot().workspaces.some((entry) => entry.id === workspaceId)) {
    throw new Error("Choose a workspace that is open in Nora.");
  }
  return workspaceId;
}

export function createRoutineOperations(options: NoraToolOperationOptions): NoraRoutineOperations {
  const store = options.routines;
  return {
    list(botId, context) {
      if (!store) unavailable();
      const id = resolveBotId(botId, context);
      requireBot(options, id, context);
      const routines = store.list(id).routines;
      return routines.map((routine) => toRoutineInfo(routine, nameIn(routines)));
    },
    create(input: CreateNoraRoutineInput, context) {
      if (!store) unavailable();
      const botId = resolveBotId(input.botId, context, true);
      const bot = requireBot(options, botId, context);
      const workspaceId = resolveWorkspaceId(options, bot, context, input.workspaceId);
      return toRoutineInfo(store.create({
        botId,
        name: input.name,
        instruction: input.instruction,
        schedule: input.schedule,
        active: input.active ?? true,
        timezone: input.timezone ?? localTimezone(),
        workspaceId,
        runIn: input.runIn ?? "thread",
        missedPolicy: input.missedPolicy ?? "skip",
        ...(input.quietWhenOk !== undefined ? { quietWhenOk: input.quietWhenOk } : {}),
        ...(input.useHeartbeatFile !== undefined ? { useHeartbeatFile: input.useHeartbeatFile } : {}),
        ...(input.trigger ? { trigger: input.trigger } : {})
      }), nameIn(store.list(botId).routines));
    },
    update(input: UpdateNoraRoutineInput, context) {
      if (!store) unavailable();
      const botId = resolveBotId(input.botId, context, true);
      const bot = requireBot(options, botId, context);
      const current = store.list(botId).routines.find((routine) => routine.id === input.id);
      if (!current) throw new Error("This routine no longer exists. Call list_routines for the ids.");
      const workspaceId = resolveWorkspaceId(options, bot, context, input.workspaceId ?? current.workspaceId);
      const quietWhenOk = input.quietWhenOk ?? current.quietWhenOk;
      const useHeartbeatFile = input.useHeartbeatFile ?? current.useHeartbeatFile;
      const trigger = input.trigger ?? current.trigger;
      const next: RoutineInput = {
        botId: current.botId,
        name: input.name ?? current.name,
        instruction: input.instruction ?? current.instruction,
        schedule: input.schedule ?? current.schedule,
        active: input.active ?? current.active,
        timezone: input.timezone ?? current.timezone,
        workspaceId,
        runIn: input.runIn ?? current.runIn,
        missedPolicy: input.missedPolicy ?? current.missedPolicy,
        ...(quietWhenOk !== undefined ? { quietWhenOk } : {}),
        ...(useHeartbeatFile !== undefined ? { useHeartbeatFile } : {}),
        ...(trigger ? { trigger } : {})
      };
      return toRoutineInfo(store.update(input.id, next), nameIn(store.list(botId).routines));
    },
    remove(id, botId, context) {
      if (!store) unavailable();
      const ownerId = resolveBotId(botId, context, true);
      requireBot(options, ownerId, context);
      const current = store.list(ownerId).routines.find((routine) => routine.id === id);
      if (!current) throw new Error("This routine no longer exists. Call list_routines for the ids.");
      store.remove(id);
      return toRoutineInfo(current);
    }
  };
}
