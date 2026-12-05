import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { MessageForkControls } from "@/components/app/types/nativePanels.types";

export function useForkThread(
  conversationId: string | null,
  enabled: boolean,
  forkThread: (sourceConversationId: string, itemId: string) => Promise<void>
): { controls: MessageForkControls | undefined; error: string | null } {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inFlight = useRef(false);

  useEffect(() => { setError(null); }, [conversationId]);

  const fork = useCallback((itemId: string) => {
    if (!conversationId || inFlight.current) return;
    inFlight.current = true;
    setPending(true);
    setError(null);
    void forkThread(conversationId, itemId).catch((cause: unknown) => {
      setError(cause instanceof Error && cause.message ? cause.message : "Could not fork this thread.");
    }).finally(() => {
      inFlight.current = false;
      setPending(false);
    });
  }, [conversationId, forkThread]);

  const controls = useMemo<MessageForkControls | undefined>(
    () => enabled && conversationId ? { pending, fork } : undefined,
    [enabled, conversationId, pending, fork]
  );

  return { controls, error };
}
