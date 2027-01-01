import { useState } from "react";
import { NORA_BOT_ID } from "@shared/bots/catalog";
import { findBot } from "@/state/botChats";
import { useBots } from "@/hooks/useBots";
import { useRuntimeSession } from "@/hooks/useRuntimeSession";
import { BotChatScreen } from "./BotChatScreen";
import { ChatScreen } from "./ChatScreen";

/** Nora's tab: her one chat on this computer, or where it begins. It swaps between them in place, so the tab always starts on her. */
export function NoraChatScreen({ runtimeId }: { runtimeId: string }) {
  const lookup = useRuntimeSession(runtimeId);
  const { state } = useBots(lookup.status === "ready" ? lookup.session : null);
  // Known before the computer lists the chat that was just started here.
  const [opened, setOpened] = useState<string | null>(null);
  const bots = state.status === "ready" ? state.value : state.status === "error" ? state.stale : null;
  const chatId = (bots && findBot(bots, NORA_BOT_ID, { kind: "global" })?.chatConversationId) ?? opened;
  return chatId ? <ChatScreen key={chatId} runtimeId={runtimeId} conversationId={chatId} inTab />
    : <BotChatScreen runtimeId={runtimeId} botId={NORA_BOT_ID} workspaceId={null} onOpenChat={setOpened} inTab />;
}
