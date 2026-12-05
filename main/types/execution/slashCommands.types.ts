import type { AgentInfo, SlashCommand } from "@anthropic-ai/claude-agent-sdk";
import type { ConversationInvocation } from "./gateway.types";
import type { SlashCommandEntry, SlashCommandsRequest } from "@shared/types/conversation/slashCommands.types";

export interface ClaudeCommandsPayload {
  commands: readonly SlashCommand[];
  agents: readonly AgentInfo[];
}

export interface ClaudeSlashCommandsOptions {
  ttlMs?: number;
  now?: () => number;
  read?: (cwd: string) => Promise<ClaudeCommandsPayload>;
}

export interface SlashCommandsIpcMain {
  handle(channel: string, listener: (event: ConversationInvocation, input: unknown) => Promise<unknown>): void;
  removeHandler(channel: string): void;
}

export interface SlashCommandsIpcDeps {
  ipc: SlashCommandsIpcMain;
  isAllowedSender(event: ConversationInvocation): boolean;
  list(request: SlashCommandsRequest): Promise<SlashCommandEntry[]>;
}
