import { createReconnectingClient } from "@/components/app/logic/reconnectingClient";
import type { ConversationClient } from "@/components/app/types/conversationClient.types";
import { createConversationClient } from "./createConversationClient";
import { nativeConversationBridge } from "./nativeRuntimeClient";

const RETRY_MS = 2_000;

/** The window's client for one computer's threads, whose live updates reconnect after an error. */
export function createLiveConversationClient(environmentId: string, online: () => boolean): ConversationClient {
  return createReconnectingClient(createConversationClient(nativeConversationBridge, environmentId), { online,
    schedule(work) { const timer = setTimeout(work, RETRY_MS); return () => clearTimeout(timer); } });
}
