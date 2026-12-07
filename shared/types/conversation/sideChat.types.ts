export interface SideChatExcerpt {
  role: "user" | "assistant";
  text: string;
}

export type SideChatCommandMatch = { matched: true; prompt: string } | { matched: false };

export type NoraSlashCommandMatch =
  | { kind: "side-chat"; prompt: string }
  | { kind: "compact" }
  | { kind: "new-thread" }
  | { kind: "model-picker" }
  | { kind: "none" };
