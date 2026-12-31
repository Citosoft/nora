import { isNoraChat, NORA_CHAT } from "@shared/bots/noraChat";
import { createBotThread, createNoraThread } from "@main/bots/conversations/runner";
import { sameProviderBinding } from "@shared/conversations/providerBinding";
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

/** Whether a task has only ever been refused for being signed out. It has no work to keep, so it may start again on a provider that is signed in. */
function refusedSignedOut(deps: DirectCoordinatorOptions, threadId: string): boolean {
  const history = deps.host.conversationHistory({ conversationId: threadId, scope: "runs" });
  return history.scope === "runs" && history.nextBefore === null && history.runs.length > 0
    && history.runs.every((run) => run.state === "failed" && run.failure?.code === "authentication");
}

/** A submitted handoff keeps the work thread and its history, and checks the old binding atomically. */
export async function directBindingChange(deps: DirectCoordinatorOptions, botId: string, threadId: string) {
  if (!isNoraChat(botId)) return;
  const thread = deps.host.header(threadId)?.conversation;
  if (!thread) throw new Error("Nora’s work thread is no longer available.");
  const expected = thread.provider;
  const next = await deps.noraBinding(thread.workspace, refusedSignedOut(deps, threadId) ? undefined : expected);
  if (!sameProviderBinding(expected, next)) return { expected, next };
}
