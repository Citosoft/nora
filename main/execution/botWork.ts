import { isNoraChat } from "@shared/bots/noraChat";
import type { Conversation, ConversationCommand } from "@shared/types/conversation/contracts.types";

type BotConversation = Pick<Conversation, "bot" | "group" | "direct">;

const isBotConversation = ({ bot, group, direct }: BotConversation): boolean =>
  Boolean(bot || group || (direct && !isNoraChat(direct.botId)));

/** Whether a command sets a bot to work, in its own thread, a group or a direct chat. Nora and ordinary threads are not bots; reading, stopping and managing a bot's threads is not work. */
export function startsBotWork(command: ConversationCommand, conversationOf: (id: string) => BotConversation | undefined): boolean {
  switch (command.kind) {
    case "create":
      return command.initialInstruction !== undefined
        && Boolean(command.botId || command.group || (command.direct && !isNoraChat(command.direct.botId)));
    case "submit": case "steer-queued": case "force-steer-queued": case "continue-queue": {
      const conversation = conversationOf(command.conversationId);
      return conversation !== undefined && isBotConversation(conversation);
    }
    default: return false;
  }
}
