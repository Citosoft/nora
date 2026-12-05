import { useState } from "react";
import { ConversationAccessError } from "@shared/conversations/errors";
import { newBranchIds, sendBranchMessage } from "@/components/app/logic/chatBranchSend";
import { chatBranchClient } from "@/components/app/clients/chatBranchClient";
import { canForceEndThread } from "@/components/app/logic/threadStopControl";
import type { ChatThreadSend, ChatThreadSendInput } from "@/components/app/types/chatThreadDetail.types";
import { readIpcErrorMessage } from "@/components/app/logic/ipcErrorMessage";

/** Sending to one of a chat's work threads (or starting a draft branch), with retry-safe identities, and stopping its turn. */
export function useChatThreadSend({ client, target, chatId, composer, onComposerChange, onStarted, reload, active }: ChatThreadSendInput): ChatThreadSend {
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const send = async (): Promise<void> => {
    const text = composer.text.trim();
    const ids = composer.pending ?? newBranchIds();
    onComposerChange({ pending: ids });
    setSending(true); setError(null);
    try {
      const threadId = await sendBranchMessage({ conversations: client, branches: chatBranchClient }, target, chatId, text, ids);
      onComposerChange({ text: "", pending: null });
      if (target.kind === "draft") onStarted?.(threadId);
      reload();
    } catch (cause) {
      if (target.kind === "thread" && cause instanceof ConversationAccessError && ["invalid", "conflict", "missing", "environment"].includes(cause.code)) {
        onComposerChange({ pending: null });
      }
      // The same identities are kept for uncertain delivery, so Retry repeats this message rather than sending a second one.
      setError(readIpcErrorMessage(cause, "Delivery was not confirmed. Retry sends the same message."));
    } finally { setSending(false); }
  };
  const discard = (): void => {
    if (sending) return;
    onComposerChange({ text: "", pending: null });
    setError(null);
  };
  const forceEnd = active ? canForceEndThread(active.state) : false;
  const stop = active ? {
    label: forceEnd ? "End turn" : "Stop",
    disabled: false,
    onStop: () => void client.execute({ kind: "interrupt", commandId: crypto.randomUUID(), conversationId: active.conversationId, runId: active.id })
      .catch((cause: unknown) => setError(readIpcErrorMessage(cause, "The reply could not be stopped.")))
  } : null;
  return { sending, error, send, discard, stop };
}
