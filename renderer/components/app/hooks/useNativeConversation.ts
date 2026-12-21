import { startTransition, useCallback, useEffect, useState } from "react";
import type { NativeConversationDeps } from "@/components/app/types/nativeConversation.types";
import type { ConversationView } from "@shared/types/conversation/conversationView.types";
import { applyConversationEvent, mergeRunHistory, mergeTimeline } from "@shared/conversations/conversationView";
import { loadNativeRunHistory } from "@/components/app/logic/nativeRunHistory";
import { readIpcErrorMessage } from "@/components/app/logic/ipcErrorMessage";

export function useNativeConversation({ client, conversationId, activityOnly = false }: NativeConversationDeps) {
  const [view, setView] = useState<ConversationView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    let disposed = false;
    let stop = (): void => {};
    setView(null); setError(null);
    if (conversationId) void (async () => {
      const [header, history] = await Promise.all([client.header(conversationId), client.history({ conversationId, scope: "timeline", limit: activityOnly ? 12 : 100 })]);
      if (disposed) return;
      if (!header) throw new Error("Conversation was not found on its execution host");
      if (history.scope !== "timeline") throw new Error("Incompatible conversation history");
      const runHistory = activityOnly ? { runs: header.activeRuns, nextBefore: null } : await loadNativeRunHistory(client, conversationId, history.items);
      if (disposed) return;
      startTransition(() => setView({ header, items: history.items, nextBefore: history.nextBefore, runHistory }));
      stop = client.subscribe({
        conversationId,
        after: header.cursor,
        onEvent: (event) => {
          if (!disposed) startTransition(() => setView((current) => current ? applyConversationEvent(current, event) : current));
        },
        onEvents: (events) => {
          if (!disposed && events.length) {
            startTransition(() => setView((current) => current ? events.reduce(applyConversationEvent, current) : current));
          }
        },
        onError: (cause) => { if (!disposed) setError(cause.message); }
      });
    })().catch((cause: unknown) => { if (!disposed) setError(readIpcErrorMessage(cause, "Conversation is unavailable")); });
    return () => { disposed = true; stop(); };
  }, [client, conversationId, revision, activityOnly]);
  const older = useCallback(async (): Promise<void> => {
    if (!view?.nextBefore || !conversationId) return;
    try {
      const page = await client.history({ conversationId, scope: "timeline", before: view.nextBefore, limit: 100 });
      if (page.scope !== "timeline") return;
      const runHistory = await loadNativeRunHistory(client, conversationId, page.items, view.runHistory);
      startTransition(() => setView((current) => current?.header.conversation.id === conversationId
        ? { ...current, items: mergeTimeline(page.items, current.items), nextBefore: page.nextBefore,
          runHistory: { ...runHistory, runs: mergeRunHistory(runHistory.runs, current.runHistory.runs) } } : current));
    } catch (cause) { setError(readIpcErrorMessage(cause, "Older messages could not be loaded")); }
  }, [view?.nextBefore, view?.runHistory, conversationId, client]);
  return { view: view?.header.conversation.id === conversationId ? view : null, error, older, reload: () => setRevision((value) => value + 1) };
}
