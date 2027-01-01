import type { RemoteBot } from "@shared/types/remote-access/runtimeApi.types";
import type { CommandRunner, PendingCreateBotChat } from "@/types/pendingCommand.types";
import { buildCreateBotChat } from "@/commands/commandBuilders";
import { useRemoteAccess } from "./useRemoteAccess";
import { useStartCreate } from "./useStartCreate";
import type { OutgoingMessage } from "@/types/composer.types";

/** Starts a bot's direct chat with the user's first message as one saved command, then opens the chat. */
export function useStartBotChat(runner: CommandRunner, runtimeId: string, open: (conversationId: string) => void) {
  const { commandDeps } = useRemoteAccess();
  const { submit, retry, unsent, error } = useStartCreate<PendingCreateBotChat>(runner, runtimeId, "create-bot-chat", open);
  const start = (input: { bot: Pick<RemoteBot, "id" | "name" | "scope">; message: OutgoingMessage }): Promise<void> =>
    submit(buildCreateBotChat(commandDeps, { runtimeId, ...input }));
  return { start, retry, unsent, error };
}
