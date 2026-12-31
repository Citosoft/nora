import { useCallback, useEffect, useRef, useState } from "react";
import type { RemoteSettings } from "@shared/types/remote-access/management.types";
import type { RuntimeSession } from "@shared/types/remote-access/client/runtimeSession.types";
import type { ThreadPreferencesState } from "@/types/threadPreferences.types";
import { errorMessage } from "@shared/remote-access/client/remoteRequestError";
import { useSessionResource } from "./useSessionResource";

/** A computer's thread preferences. A change shows at once, is saved in the order it was made, and is undone if saving fails. */
export function useThreadPreferences(session: RuntimeSession): ThreadPreferencesState {
  const { state, refresh } = useSessionResource(session, (client) => client.settings(), { key: "settings", isAffectedBy: () => false });
  const [unsaved, setUnsaved] = useState<Partial<RemoteSettings>>({});
  const [saveError, setSaveError] = useState<string | null>(null);
  const saving = useRef(0);
  const queue = useRef<Promise<void>>(Promise.resolve());
  const saved = state.status === "ready" ? state.value : state.status === "error" ? state.stale : null;

  useEffect(() => {
    if (saving.current === 0) setUnsaved({});
  }, [saved]);

  const change = useCallback((patch: Partial<RemoteSettings>): void => {
    saving.current += 1;
    setSaveError(null);
    setUnsaved((current) => ({ ...current, ...patch }));
    queue.current = queue.current.then(async () => {
      try {
        await session.client.updateSettings(patch);
      } catch (failure) {
        setSaveError(errorMessage(failure));
        setUnsaved({});
      } finally {
        saving.current -= 1;
        if (saving.current === 0) refresh();
      }
    });
  }, [refresh, session]);

  return {
    settings: saved ? { ...saved, ...unsaved } : null,
    loading: state.status === "loading",
    loadError: state.status === "error" ? state.message : null,
    saveError, change, reload: refresh
  };
}
