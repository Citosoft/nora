import { useCallback, useEffect, useRef, useState } from "react";
import type { LoadState, ReplaceableResource } from "@/types/loadState.types";
import type { RuntimeClient } from "@/types/runtimeClient.types";
import type { RuntimeSession, SessionResourceOptions } from "@/types/runtimeSession.types";
import { errorMessage } from "@/api/http/remoteRequestError";
import { onReconnected, stateAfterFailure } from "@/state/connectionHealth";
import { subscribeToForeground } from "@/platform/foregroundSignals";

/**
 * A runtime-backed list kept fresh: loads on mount, reloads (debounced) on relevant realtime events, after a resync reset
 * and when the app returns to the foreground. A failed refresh keeps showing the last good value.
 */
export function useSessionResource<T>(session: RuntimeSession | null, load: (client: RuntimeClient) => Promise<T>,
  options: SessionResourceOptions): ReplaceableResource<T> {
  const [state, setState] = useState<LoadState<T>>({ status: "loading" });
  const loadRef = useRef(load);
  loadRef.current = load;
  const generation = useRef(0);
  const failed = useRef(false);
  const isAffectedBy = useRef(options.isAffectedBy);
  isAffectedBy.current = options.isAffectedBy;
  const debounceMs = options.debounceMs ?? 500;

  const refresh = useCallback(() => {
    if (!session) return;
    const current = ++generation.current;
    setState((previous) => previous.status === "ready" ? { ...previous, refreshing: true } : previous);
    loadRef.current(session.client).then((value) => {
      if (current !== generation.current) return;
      failed.current = false;
      setState({ status: "ready", value, refreshing: false });
    }, (error: unknown) => {
      if (current !== generation.current) return;
      failed.current = true;
      setState((previous) => stateAfterFailure(previous, session.getSnapshot(), errorMessage(error)));
    });
  }, [session]);

  useEffect(() => {
    setState({ status: "loading" });
    refresh();
  }, [refresh, options.key]);

  useEffect(() => {
    if (!session) return undefined;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const schedule = (): void => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(refresh, debounceMs);
    };
    const offEvents = session.onEvents((events) => {
      if (isAffectedBy.current(events)) schedule();
    });
    const offReset = session.onReset(async () => refresh());
    const offForeground = subscribeToForeground(refresh);
    const offReconnected = onReconnected(session, () => { if (failed.current) refresh(); });
    return () => {
      if (timer) clearTimeout(timer);
      offEvents();
      offReset();
      offForeground();
      offReconnected();
    };
  }, [debounceMs, refresh, session]);

  const replace = useCallback((value: T) => {
    generation.current += 1;
    setState({ status: "ready", value, refreshing: false });
  }, []);

  return { state, refresh, replace };
}
