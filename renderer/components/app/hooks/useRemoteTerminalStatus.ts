import { useEffect, useState } from "react";
import { remoteRuntimesClient } from "@/components/app/clients/remoteRuntimesClient";
import type { RemoteTerminalStatus } from "@/components/app/types/remoteWorkbench.types";

/** How the connection to a terminal on another computer is doing. Call before the hook that opens it, so nothing is missed. */
export function useRemoteTerminalStatus(runtimeId: string, terminalId: string): RemoteTerminalStatus {
  const [status, setStatus] = useState<RemoteTerminalStatus>("connecting");
  useEffect(() => {
    setStatus("connecting");
    return remoteRuntimesClient.onTerminal((update) => {
      if (update.runtimeId !== runtimeId || update.terminalId !== terminalId || update.event.kind === "output") return;
      setStatus(update.event.kind === "exit" ? "exited" : update.event.kind);
    });
  }, [runtimeId, terminalId]);
  return status;
}
