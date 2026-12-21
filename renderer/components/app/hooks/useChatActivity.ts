import { useEffect, useMemo, useState } from "react";
import { buildChatActivity } from "@/components/app/logic/chatActivity";
import { chatActionHistory } from "@/components/app/logic/chatActionHistory";
import type { ChatActivityEvent } from "@/components/app/types/chatActivity.types";
import type { ChatWorkThread } from "@/components/app/types/chatPanels.types";
import type { NativeConversationPorts } from "@/components/app/types/nativePanels.types";
import type { TimelineItem } from "@shared/types/conversation/contracts.types";

const RECENT_TASKS = 6;

/** The chat coordinator records replies, while the calls behind them live on its direct children. */
export function useChatActivity({ client, visible, workThreads }: Pick<NativeConversationPorts, "client" | "visible" | "workThreads">,
  chatId: string | null, items: readonly TimelineItem[] | undefined) {
  const tasks = useMemo(() => workThreads.filter(thread => thread.parentId === chatId && !thread.branch)
    .slice(0, RECENT_TASKS), [workThreads, chatId]);
  const cache = useMemo(() => new Map<string, Promise<ChatActivityEvent[]>>(), [client, chatId]);
  const [history, setHistory] = useState<readonly ChatActivityEvent[]>([]);
  useEffect(() => {
    if (!visible || !chatId) return;
    let disposed = false;
    const keys = new Set<string>();
    const pages = tasks.map(thread => {
      const key = historyKey(thread);
      keys.add(key);
      const saved = cache.get(key);
      if (saved) return saved;
      const page = client.history({ conversationId: thread.id, scope: "timeline", limit: 100 })
        .then(result => result.scope === "timeline" ? chatActionHistory(thread.id, result.items) : [])
        .catch(() => {
          // A temporarily unavailable checkout should not blank its history for the life of the tab.
          cache.delete(key);
          return [];
        });
      cache.set(key, page);
      return page;
    });
    for (const key of cache.keys()) if (!keys.has(key)) cache.delete(key);
    void Promise.all(pages).then(results => {
      if (disposed) return;
      const next = results.flat();
      setHistory(current => current.length === next.length && current.every((event, i) => event === next[i]) ? current : next);
    });
    return () => { disposed = true; };
  }, [visible, client, chatId, tasks, cache]);
  return useMemo(() => buildChatActivity(items ?? [], workThreads, history), [items, workThreads, history]);
}

// Refresh on turn boundaries and requests for input, not every streaming token.
function historyKey(thread: ChatWorkThread): string {
  return JSON.stringify([thread.id, thread.latestRun?.id, thread.latestRun?.state]);
}
