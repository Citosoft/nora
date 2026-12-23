import { useCallback, useEffect, useState } from "react";
import type { LoadState } from "@/types/loadState.types";

/**
 * Runs `load` on mount and whenever it changes; `reload` runs it again, keeping what is shown until the new value
 * arrives. Results of a replaced run are ignored. Give the component a `key` when the subject itself changes.
 */
export function useLoad<T>(load: (signal: AbortSignal) => Promise<T>, failureMessage: (error: unknown) => string):
  { readonly state: LoadState<T>; readonly reload: () => void; /** A requested reload has not finished, so `state` may be out of date. */ readonly reloading: boolean } {
  const [state, setState] = useState<LoadState<T>>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [settledAttempt, setSettledAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setState((current) => current.status === "ready" ? current : { status: "loading" });
    load(controller.signal).then(
      (value): LoadState<T> => ({ status: "ready", value }),
      (error: unknown): LoadState<T> => ({ status: "failed", message: failureMessage(error) })
    ).then((next) => {
      if (controller.signal.aborted) return;
      setState(next);
      setSettledAttempt(attempt);
    });
    return () => controller.abort();
  }, [load, failureMessage, attempt]);
  const reload = useCallback(() => setAttempt((current) => current + 1), []);
  return { state, reload, reloading: attempt !== settledAttempt };
}
