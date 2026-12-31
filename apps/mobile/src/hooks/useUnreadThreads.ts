import { useCallback, useMemo } from "react";
import { useFocusEffect } from "expo-router";
import { unreadThreadIds } from "@shared/inbox/projection";
import type { RuntimeSession } from "@shared/types/remote-access/client/runtimeSession.types";
import { useInbox } from "./useInbox";

/** Chats with finished work you haven't seen, from the computer's inbox; read again on returning, since opening a chat reads it. */
export function useUnreadThreads(session: RuntimeSession | null): ReadonlySet<string> {
  const { state, refresh } = useInbox(session, true);
  useFocusEffect(useCallback(() => refresh(), [refresh]));
  const items = state.status === "ready" ? state.value.items : state.status === "error" ? state.stale?.items : undefined;
  return useMemo(() => new Set(unreadThreadIds(items ?? [])), [items]);
}
