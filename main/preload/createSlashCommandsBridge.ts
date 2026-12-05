import { slashCommandsChannel, slashCommandsReplySchema } from "@shared/conversations/slashCommands";
import type { SlashCommandsBridge } from "@shared/types/conversation/slashCommands.types";
import { invokeIpc } from "./invokeIpc";

export function createSlashCommandsBridge(): SlashCommandsBridge {
  return {
    async list(input) {
      const reply = slashCommandsReplySchema.safeParse(await invokeIpc(slashCommandsChannel, input));
      if (!reply.success) throw new Error("Nora returned an incompatible response for slash commands");
      if (!reply.data.ok) throw new Error(reply.data.message);
      return reply.data.commands;
    }
  };
}
