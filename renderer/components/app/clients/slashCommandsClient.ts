import type { SlashCommandsBridge } from "@shared/types/conversation/slashCommands.types";

export const slashCommandsClient: SlashCommandsBridge = {
  list: (input) => window.nora.slashCommands.list(input)
};
