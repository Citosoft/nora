import type { BotHomeReply } from "@shared/ipc/types/botHomeGateway.types";
import type { BotDefinition } from "@shared/types/bots/bots.types";
import type { ConversationInvocation } from "@main/types/execution/gateway.types";
import type { BotHomeStore } from "@main/types/bots/home.types";

export interface BotHomeIpcDeps {
  ipc: {
    handle(channel: string, handler: (event: ConversationInvocation, input: unknown) => Promise<BotHomeReply>): void;
    removeHandler(channel: string): void;
  };
  botHome: BotHomeStore;
  /** Finds a bot definition in a workspace (or globally when workspaceId is null) to resolve shared paths and sync SOUL.md. */
  findBot(workspaceId: string | null, botId: string): { bot: BotDefinition; sharedWorkspacePath: string | null } | null;
  /** Persists updated `instructions` when `SOUL.md` is edited from the bot files panel. */
  syncSoulToBot(bot: BotDefinition, instructions: string): Promise<void>;
  openFolder(path: string): Promise<void>;
  isAllowedSender(event: ConversationInvocation): boolean;
}
