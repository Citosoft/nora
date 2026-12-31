import { executeRequestSchema, readRequestSchema } from "@shared/conversations/gateway";
import { threadReadResponseSchema } from "@shared/remote-access/runtimeApi";
import type { ConversationCommand } from "@shared/types/conversation/contracts.types";
import type { RemoteAuditEntry } from "@shared/types/remote-access/remoteAccess.types";
import type { RuntimeApiOptions } from "@main/types/remote-access/http/runtime.types";
import { readConversation } from "@main/execution/readConversation";
import { remoteProviderBinding } from "./defaultBinding";
import { RuntimeFailure } from "./failure";
import { requireRemoteConversation } from "./readRoutes";

/** How each thread command appears in this computer's remote activity. */
export const THREAD_COMMAND_ACTIONS: Record<ConversationCommand["kind"], RemoteAuditEntry["action"]> = {
  create: "create-conversation", fork: "create-conversation", submit: "send-message", respond: "decide-action",
  interrupt: "cancel-task", "stop-background-task": "cancel-task",
  rename: "update-conversation", archive: "update-conversation", unarchive: "update-conversation",
  "edit-queued": "control-thread", "remove-queued": "control-thread", "move-queued": "control-thread", "steer-queued": "control-thread", "force-steer-queued": "control-thread",
  "continue-queue": "control-thread", reconcile: "control-thread", "set-access": "control-thread", "set-additional-directories": "control-thread",
  "set-direct-workspace": "control-thread", "reset-direct": "control-thread", "set-message-pin": "control-thread", "undo-turn": "control-thread"
};

function requireThisRuntime(options: RuntimeApiOptions, environmentId: string): void {
  if (environmentId !== options.host.environmentId) throw new RuntimeFailure("not-found", "This thread belongs to a different computer.");
}

export function parseThreadCommand(options: RuntimeApiOptions, body: unknown): ConversationCommand {
  const request = executeRequestSchema.parse(body);
  requireThisRuntime(options, request.environmentId);
  return request.command;
}

/** Bot and group chats run on their configured models; elsewhere a new model or permission mode must be one this computer offers. */
export async function checkProviderChange(options: RuntimeApiOptions, command: Extract<ConversationCommand, { kind: "submit" }>): Promise<void> {
  const { conversation } = requireRemoteConversation(options, command.conversationId);
  if (!command.providerChange) return;
  if (conversation.direct || conversation.group) throw new RuntimeFailure("invalid", "Bot and group chats use their configured models.");
  await remoteProviderBinding(options, conversation.workspace, command.providerChange.next);
}

/**
 * Limits what another computer may ask for beyond the host's own checks. The host resolves a checkout to its registered
 * folder and ignores the caller's path, but takes additional folders as given, so those can only be chosen on this computer.
 */
export async function authorizeThreadCommand(options: RuntimeApiOptions, command: ConversationCommand): Promise<void> {
  switch (command.kind) {
    case "create":
      if (command.additionalDirectories?.length) throw new RuntimeFailure("forbidden", "Extra folders can only be added on the computer that has them.");
      // Other sources mark threads this computer's own features start, and change which tools the agent gets.
      if (command.source && command.source.kind !== "side-chat") throw new RuntimeFailure("forbidden", "This kind of thread can only be started on its own computer.");
      if (command.parentId) requireRemoteConversation(options, command.parentId);
      if (!command.direct && !command.group) await remoteProviderBinding(options, command.workspace, command.provider);
      return;
    case "set-additional-directories": throw new RuntimeFailure("forbidden", "Extra folders can only be changed on the computer that has them.");
    case "fork": requireRemoteConversation(options, command.sourceConversationId); return;
    case "submit": return checkProviderChange(options, command);
    default: requireRemoteConversation(options, command.conversationId);
  }
}

export async function readRemoteThread(options: RuntimeApiOptions, body: unknown): Promise<Response> {
  const request = readRequestSchema.parse(body);
  requireThisRuntime(options, request.environmentId);
  return Response.json(threadReadResponseSchema.parse({ result: await readConversation(options.host, request) }));
}
