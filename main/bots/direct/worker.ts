import { isNoraChat, NORA_CHAT } from "@shared/bots/noraChat";
import { createBotThread, createNoraThread } from "@main/bots/conversations/runner";
import { sameModel } from "@shared/personalization/favoriteModels";
import type { DirectCoordinatorOptions, DirectWorker, DirectWorkerDeps } from "@main/types/bots/chats.types";

/**
 * A direct chat's bot in one workspace, or null when it is not available there. A configured bot works as itself on its own model;
 * Nora works in ordinary Nora threads on its chat model, so that work lists with the rest of Nora's threads.
 */
export function directWorker(deps: DirectWorkerDeps, workspaceId: string, botId: string): DirectWorker | null {
  if (isNoraChat(botId)) {
    return { profile: NORA_CHAT, start: async (parent, workspace, title, options) => createNoraThread(deps, parent, workspace, title, await deps.noraBinding(workspace), options) };
  }
  const bot = deps.bot(workspaceId, botId);
  return bot ? { profile: bot, start: (parent, workspace, title, options) => createBotThread(deps, parent, bot, workspace, title, options) } : null;
}

/** A submitted handoff keeps the work thread and its history, and checks the old binding atomically. */
export async function directModelChange(deps: DirectCoordinatorOptions, botId: string, threadId: string) {
  if (!isNoraChat(botId)) return;
  const selected = deps.noraChatModel();
  if (!selected) return;
  const thread = deps.host.header(threadId)?.conversation;
  if (!thread) throw new Error("Nora’s work thread is no longer available.");
  const expected = thread.provider;
  if (sameModel(expected, selected)) return;
  const next = await deps.noraBinding(thread.workspace);
  if (!sameModel(next, selected)) throw new Error("Nora’s chat model changed or is unavailable. Check the model in Bots settings.");
  if (expected.kind === next.kind && expected.instanceId === next.instanceId) {
    return { expected, next: { ...next, permissionPolicy: expected.permissionPolicy } };
  }
  return { expected, next };
}
