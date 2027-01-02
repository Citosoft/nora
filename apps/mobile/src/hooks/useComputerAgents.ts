import { useCallback, useEffect, useMemo, useState } from "react";
import type { RuntimeSession } from "@shared/types/remote-access/client/runtimeSession.types";
import type { Software, SoftwareRequest } from "@shared/types/software-updates/software.types";
import { errorMessage } from "@shared/remote-access/client/remoteRequestError";
import { isForeground } from "@/platform/isForeground";
import { readComputerAgents } from "@/state/computerAgents";
import { useSessionResource } from "./useSessionResource";

const FOLLOW_MS = 2_000;
const never = (): boolean => false;

/** The agent programs on a computer, followed while one is being installed or updated. */
export function useComputerAgents(session: RuntimeSession) {
  const { state, refresh, replace } = useSessionResource<Software>(session, (client) => client.software({ kind: "read", recheck: false }), { key: "software", isAffectedBy: never });
  const [error, setError] = useState<string | null>(null);
  const software = state.status === "ready" ? state.value : state.status === "error" ? state.stale : null;
  const view = useMemo(() => software && readComputerAgents(software), [software]);
  const working = view?.working ?? false;
  useEffect(() => {
    if (!working) return undefined;
    const timer = setInterval(() => { if (isForeground()) refresh(); }, FOLLOW_MS);
    return () => clearInterval(timer);
  }, [refresh, working]);
  const send = useCallback((request: SoftwareRequest): void => {
    setError(null);
    session.client.software(request).then(replace, (cause: unknown) => setError(errorMessage(cause)));
  }, [replace, session]);
  return { view, loadError: state.status === "error" ? state.message : null, error, refresh, send };
}
