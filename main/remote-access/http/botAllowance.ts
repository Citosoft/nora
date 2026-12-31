import type { RuntimeApiOptions } from "@main/types/remote-access/http/runtime.types";
import { botAllowanceRequestSchema, botAllowanceResponseSchema } from "@shared/remote-access/botAllowance";
import { isNoraChat } from "@shared/bots/noraChat";
import type { ConversationCommand } from "@shared/types/conversation/contracts.types";
import { chattableBots } from "./botChats";
import { RuntimeFailure } from "./failure";

export function handleBotAllowanceRequest(options: RuntimeApiOptions, body: unknown): Response {
  if (!options.botAllowance) throw new RuntimeFailure("unavailable", "Bots are not limited on this computer.");
  options.botAllowance.set(botAllowanceRequestSchema.parse(body).until);
  const bots = chattableBots(options.boot()).filter((bot) => !isNoraChat(bot.id)).length;
  return Response.json(botAllowanceResponseSchema.parse({ bots }));
}

/** Refuses a message to bots while they are paused. Reading and stopping their chats, and Nora's own, stay possible. `invalid`, because phones replace the wording of `forbidden`. */
export function requireBotsAllowed(options: RuntimeApiOptions, command: ConversationCommand): void {
  if (command.kind !== "submit") return;
  const paused = options.botAllowance?.paused() ?? null;
  if (paused === null) return;
  const conversation = options.host.header(command.conversationId)?.conversation;
  if (!conversation) return;
  if (conversation.bot || conversation.group || (conversation.direct && !isNoraChat(conversation.direct.botId))) throw new RuntimeFailure("invalid", paused);
}
