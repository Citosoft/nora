import { useCallback, useEffect, useRef, useState } from "react";
import { errorMessage } from "@shared/remote-access/client/remoteRequestError";
import type { RemoteConnectorsRequest } from "@shared/types/remote-access/connectors.types";
import { useConnectors } from "./useConnectors";

/** Sends one card's requests, keeping which is under way and why the last one failed. */
export function useConnectorRequest() {
  const { send: sendRequest } = useConnectors();
  const [sending, setSending] = useState<RemoteConnectorsRequest["kind"] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const send = useCallback(async (request: RemoteConnectorsRequest): Promise<void> => {
    setSending(request.kind);
    setError(null);
    try { await sendRequest(request); }
    catch (failure) { if (mounted.current) setError(errorMessage(failure)); }
    finally { if (mounted.current) setSending(null); }
  }, [sendRequest]);
  return { sending, error, send };
}
