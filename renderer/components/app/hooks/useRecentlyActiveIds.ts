import { useState } from "react";
import { touchRecentId } from "@/components/app/logic/recentlyActiveIds";

/**
 * The most recently active ids, newest first, capped at `limit`. Lets a stack of kept-mounted tabs release the
 * ones nobody has looked at lately instead of holding every tab ever opened in memory.
 */
export function useRecentlyActiveIds(activeId: string | null, limit: number): ReadonlySet<string> {
  const [recent, setRecent] = useState<readonly string[]>(() => activeId ? [activeId] : []);
  if (activeId && recent[0] !== activeId) {
    // Derived during render so the newly active pane is retained in the same commit that shows it.
    setRecent(touchRecentId(recent, activeId, limit));
  }
  return new Set(recent);
}
