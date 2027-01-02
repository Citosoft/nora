import { createContext, useCallback, useEffect, useMemo, type ReactNode } from "react";
import { capabilityGate } from "@shared/remote-access/client/runtimeCompatibility";
import type { ConnectedRuntime } from "@/types/connectedRuntime.types";
import type { ConnectorsHandle } from "@/types/connectors.types";
import { connectorPollDelay } from "@/state/connectors";
import { affectsSummaries } from "@/state/eventRelevance";
import { isForeground } from "@/platform/isForeground";
import { useSessionResource } from "@/hooks/useSessionResource";

export const ConnectorsContext = createContext<ConnectorsHandle | null>(null);

interface ConnectorsProviderProps {
  runtime: ConnectedRuntime;
  /** An agent is at work in this chat, so a connector may ask for something at any time. */
  working: boolean;
  children: ReactNode;
}

/** Follows a computer's connectors while a chat is open. */
export function ConnectorsProvider({ runtime: { session, snapshot: { info } }, working, children }: ConnectorsProviderProps) {
  const gate = useMemo(() => capabilityGate(info.status === "ready" ? info.value : null, "connectors.manage"), [info]);
  const { state: loaded, refresh, replace } = useSessionResource(gate.enabled ? session : null, (client) => client.connectors({ kind: "list" }),
    { key: "connectors", isAffectedBy: affectsSummaries });
  const state = loaded.status === "ready" ? loaded.value : null;
  const delay = gate.enabled ? connectorPollDelay(state, working) : null;
  useEffect(() => {
    if (delay === null) return undefined;
    const timer = setInterval(() => { if (isForeground()) refresh(); }, delay);
    return () => clearInterval(timer);
  }, [delay, refresh]);
  const send = useCallback<ConnectorsHandle["send"]>(async (request) => { replace(await session.client.connectors(request)); }, [replace, session]);
  const value = useMemo<ConnectorsHandle>(() => ({ gate, state, send }), [gate, send, state]);
  return <ConnectorsContext.Provider value={value}>{children}</ConnectorsContext.Provider>;
}
