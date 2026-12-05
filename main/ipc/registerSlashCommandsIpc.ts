import { slashCommandsChannel, slashCommandsReplySchema, slashCommandsRequestSchema } from "@shared/conversations/slashCommands";
import type { SlashCommandsIpcDeps } from "@main/types/execution/slashCommands.types";

/** Lists composer slash commands and agents for the active provider and workspace. */
export function registerSlashCommandsIpc(deps: SlashCommandsIpcDeps): () => void {
  deps.ipc.handle(slashCommandsChannel, async (event, input) => {
    if (event.sender.isDestroyed() || !deps.isAllowedSender(event)) {
      return { ok: false, message: "Slash commands are unavailable for this window" };
    }
    const parsed = slashCommandsRequestSchema.safeParse(input);
    if (!parsed.success) {
      return { ok: false, message: parsed.error.issues[0]?.message ?? "Slash command request is not valid" };
    }
    try {
      const commands = await deps.list(parsed.data);
      return slashCommandsReplySchema.parse({ ok: true, commands });
    } catch (error) {
      return { ok: false, message: error instanceof Error ? error.message : "Slash commands could not be loaded" };
    }
  });
  return () => {
    deps.ipc.removeHandler(slashCommandsChannel);
  };
}
