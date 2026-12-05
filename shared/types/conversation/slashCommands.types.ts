import type { ProviderKind } from "@shared/types/provider/providerKind.types";

export type SlashCommandKind = "command" | "agent" | "skill";

export type SlashCommandSource = "claude" | "acp" | "nora";

export interface SlashCommandEntry {
  name: string;
  description: string;
  argumentHint?: string | null;
  aliases?: readonly string[];
  kind: SlashCommandKind;
  source: SlashCommandSource;
}

export interface SlashCommandsRequest {
  conversationId?: string;
  providerKind: ProviderKind;
  instanceId?: string;
  workspacePath: string;
  nativeConversationId?: string | null;
}

export interface SlashCommandsBridge {
  list(input: SlashCommandsRequest): Promise<SlashCommandEntry[]>;
}
