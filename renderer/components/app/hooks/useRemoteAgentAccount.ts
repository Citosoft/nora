import { useCallback, useEffect, useRef, useState } from "react";
import { useRemoteRuntimesStore } from "@/components/app/hooks/useRemoteRuntimes";
import { readIpcErrorMessage } from "@/components/app/logic/ipcErrorMessage";
import { readAgentAccount } from "@shared/remote-access/client/agentAccount";
import type { AgentAccountView } from "@shared/types/remote-access/client/computerWork.types";
import type { NativeProvider } from "@shared/ipc/types/personalizationGateway.types";

export function useRemoteAgentAccount(runtimeId: string, { kind, instanceId }: Pick<NativeProvider, "kind" | "instanceId">): { view: AgentAccountView; reload(): void } {
  const store = useRemoteRuntimesStore();
  const [view, setView] = useState<AgentAccountView>({ status: "loading" });
  const latest = useRef(0);
  const reload = useCallback((): void => {
    const request = ++latest.current;
    setView({ status: "loading" });
    readAgentAccount((message) => store.agentAccounts(runtimeId, message), { kind, instanceId }).then((next) => { if (latest.current === request) setView(next); },
      (cause: unknown) => { if (latest.current === request) setView({ status: "error", message: readIpcErrorMessage(cause, "Its account could not be read.") }); });
  }, [store, runtimeId, kind, instanceId]);
  useEffect(() => { reload(); return () => { latest.current += 1; }; }, [reload]);
  return { view, reload };
}
