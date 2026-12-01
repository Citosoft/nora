import { useCallback, useRef, useState } from "react";
import { discardBuild } from "@/components/app/logic/apps/discardBuild";
import type { AppBuildCleanupStore } from "@/components/app/types/appBuildCleanup.types";
import { readIpcErrorMessage } from "@/components/app/logic/ipcErrorMessage";

export function useAppBuildCleanup(store: AppBuildCleanupStore) {
  const pending = useRef(false);
  const [discarding, setDiscarding] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const discard = useCallback(async (id: string) => {
    if (pending.current) return;
    pending.current = true;
    setDiscarding(id); setError(null);
    try { await discardBuild(store, id); }
    catch (cause) { setError(readIpcErrorMessage(cause, "The build could not be discarded.")); }
    finally { pending.current = false; setDiscarding(null); void store.refresh(); }
  }, [store]);
  return { discard, discarding, error };
}
