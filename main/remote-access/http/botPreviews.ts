import { isBotIntroPrompt } from "@shared/bots/intro";
import { describeMessage } from "@shared/conversations/messageAttachments";
import { REMOTE_LIMITS } from "@shared/remote-access/constants";
import type { RemoteBot } from "@shared/types/remote-access/runtimeApi.types";
import type { RemoteExecutionHost } from "@main/types/remote-access/http/runtime.types";

/** Enough of the newest timeline to pass a turn's tool calls without reading a whole history for every bot. */
const RECENT_ITEMS = 40;

function lastMessage(host: Pick<RemoteExecutionHost, "conversationHistory">, conversationId: string): RemoteBot["lastMessage"] {
  const page = host.conversationHistory({ conversationId, scope: "timeline", limit: RECENT_ITEMS });
  if (page.scope !== "timeline") return null;
  for (const item of [...page.items].reverse()) {
    if (item.kind !== "message" || isBotIntroPrompt(item.text)) continue;
    const text = describeMessage(item.chatText ?? item.text, item).trim();
    if (text) return { role: item.role, text: text.slice(0, REMOTE_LIMITS.botPreviewLength), at: item.createdAt };
  }
  return null;
}

/** Adds what was last said to each bot, so a phone can list bots the way a messaging app lists people. */
export function withLastMessages(host: Pick<RemoteExecutionHost, "conversationHistory">, bots: readonly RemoteBot[]): RemoteBot[] {
  return bots.map((bot) => ({ ...bot, lastMessage: bot.chatConversationId ? lastMessage(host, bot.chatConversationId) : null }));
}
