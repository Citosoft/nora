import { useCallback, useState } from "react";
import { orgServerFailure } from "@shared/org-server/clientErrors";

/** Runs one change at a time and keeps its error for display. Resolves true when the change succeeded. */
export function useOrgAction(): {
  readonly busy: boolean;
  readonly error: string | null;
  readonly setError: (message: string | null) => void;
  readonly perform: (work: (signal: AbortSignal) => Promise<void>) => Promise<boolean>;
} {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const perform = useCallback(async (work: (signal: AbortSignal) => Promise<void>): Promise<boolean> => {
    setBusy(true);
    setError(null);
    try {
      await work(new AbortController().signal);
      return true;
    } catch (failure) {
      setError(orgServerFailure(failure, "That change could not be saved. Try again.").message);
      return false;
    } finally {
      setBusy(false);
    }
  }, []);
  return { busy, error, setError, perform };
}
