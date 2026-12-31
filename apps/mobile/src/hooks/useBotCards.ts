import { useMemo } from "react";
import type { ConversationSummary } from "@shared/types/conversation/queries.types";
import type { BotCard } from "@/types/bot.types";
import type { SessionResource } from "@/types/loadState.types";
import type { RemoteBot } from "@shared/types/remote-access/runtimeApi.types";
import type { RuntimeSession } from "@shared/types/remote-access/client/runtimeSession.types";
import { botCards } from "@/state/botCards";
import { useBots } from "./useBots";

/** A computer's bots joined with what is happening in their chats. */
export function useBotCards(session: RuntimeSession | null, summaries: readonly ConversationSummary[]): SessionResource<RemoteBot[]> & { cards: BotCard[] } {
  const { state, refresh } = useBots(session);
  const bots = state.status === "ready" ? state.value : state.status === "error" ? state.stale : null;
  const cards = useMemo(() => botCards(bots ?? [], summaries), [bots, summaries]);
  return { state, refresh, cards };
}
