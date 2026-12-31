import { useCallback, useState } from "react";
import type { UpdateConversationRequest } from "@shared/types/remote-access/runtimeApi.types";
import type { RuntimeSession } from "@shared/types/remote-access/client/runtimeSession.types";
import { errorMessage } from "@shared/remote-access/client/remoteRequestError";
import { haptics } from "@/platform/haptics";
import { useRemoteAccess } from "./useRemoteAccess";

/** Renames, archives or restores chats. Lists and open chats follow from the event the computer sends back. */
export function useConversationUpdate(session: RuntimeSession | null) {
  const { commandDeps } = useRemoteAccess();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const clearError = useCallback(() => setError(null), []);
  const update = useCallback(async (conversationId: string, change: UpdateConversationRequest["change"]): Promise<boolean> => {
    if (!session) return false;
    setBusy(true); setError(null);
    try {
      await session.client.updateConversation(conversationId, { commandId: commandDeps.createId(), change });
      haptics.success();
      return true;
    } catch (cause) {
      setError(errorMessage(cause));
      return false;
    } finally {
      setBusy(false);
    }
  }, [commandDeps, session]);
  return { update, busy, error, clearError };
}
