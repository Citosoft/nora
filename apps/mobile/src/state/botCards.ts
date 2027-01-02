import { isNoraChat } from "@shared/bots/noraChat";
import type { BotAvatarState } from "@shared/types/bots/avatar.types";
import type { ConversationSummary } from "@shared/types/conversation/queries.types";
import type { RemoteBot } from "@shared/types/remote-access/runtimeApi.types";
import type { BotCard } from "@/types/bot.types";
import type { ExecutionStateKind } from "@/types/conversationState.types";
import { workingOn, workingThread } from "./chatWork";
import { deriveExecutionState } from "./executionState";

const faces: Record<ExecutionStateKind, BotAvatarState> = {
  working: "working", queued: "working", "needs-approval": "waiting", "needs-input": "waiting", failed: "failed", stopped: "idle", done: "idle", idle: "idle"
};

export const botFace = (kind: ExecutionStateKind): BotAvatarState => faces[kind];

export const botKey = (bot: Pick<RemoteBot, "id" | "scope">): string => `${bot.id}/${bot.scope.kind === "workspace" ? bot.scope.workspaceId : ""}`;

/** Message text on one line without its Markdown marks. */
export function plainPreview(text: string): string {
  return text.replace(/```[^\n]*\n?/g, " ").replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/^\s*(?:#{1,6}|[-*+]|\d+\.|>)\s+/gm, "").replace(/\*\*|__|`/g, "").replace(/\s+/g, " ").trim();
}

function previewOf({ role, lastMessage }: RemoteBot, status: BotCard["status"], work: ConversationSummary | null): string {
  if (status?.tone === "attention" || status?.kind === "failed") return status.label;
  if (status?.kind === "working" || status?.kind === "queued") return work ? workingOn(work) : "Working on it…";
  if (lastMessage) return `${lastMessage.role === "user" ? "You: " : ""}${plainPreview(lastMessage.text)}`;
  return role || "Say hello";
}

/** Nora stays first, where she is easy to find. The rest is like a messaging app: bots waiting for you first, then the latest chats, then bots you haven't talked to in their own order. */
export function botCards(bots: readonly RemoteBot[], summaries: readonly ConversationSummary[]): BotCard[] {
  const chats = new Map(summaries.map((summary) => [summary.conversation.id, summary]));
  const cards = bots.map((bot): BotCard => {
    const chat = bot.chatConversationId ? chats.get(bot.chatConversationId) : undefined;
    const status = chat ? deriveExecutionState(chat) : null;
    const at = bot.lastMessage?.at ?? chat?.latestRun?.updatedAt ?? (bot.chatConversationId ? chat?.conversation.updatedAt : null) ?? null;
    return { key: botKey(bot), bot, status, face: status ? botFace(status.kind) : "idle", preview: previewOf(bot, status, chat ? workingThread(summaries, chat.conversation.id) : null), at };
  });
  const waits = (card: BotCard): number => Number(card.face === "waiting");
  const time = (card: BotCard): number => card.at ? Date.parse(card.at) : 0;
  const nora = (card: BotCard): number => Number(isNoraChat(card.bot.id));
  return cards.sort((left, right) => nora(right) - nora(left) || waits(right) - waits(left) || time(right) - time(left));
}
