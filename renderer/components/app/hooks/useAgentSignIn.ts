import { useEffect, useMemo, useSyncExternalStore } from "react";
import { createAgentSignIn } from "@shared/remote-access/client/agentSignIn";
import { useRemoteRuntimesStore } from "@/components/app/hooks/useRemoteRuntimes";
import { readIpcErrorMessage } from "@/components/app/logic/ipcErrorMessage";
import { invalidateModelCatalogs } from "@/components/app/logic/modelCatalogStore";
import type { AgentSignInControl } from "@/components/app/types/remoteAgents.types";
import type { NativeProvider } from "@shared/ipc/types/personalizationGateway.types";

/** Signs in one agent on another computer for as long as the caller is mounted; unmounting abandons it. */
export function useAgentSignIn(runtimeId: string, { kind, instanceId }: Pick<NativeProvider, "kind" | "instanceId">): AgentSignInControl {
  const store = useRemoteRuntimesStore();
  const signIn = useMemo(() => createAgentSignIn({ agent: { kind, instanceId }, send: (request) => store.agentAccounts(runtimeId, request), describeError: readIpcErrorMessage,
    wait: (delayMs) => new Promise((resolve) => setTimeout(resolve, delayMs)), onSignedIn: () => invalidateModelCatalogs({ kind, instanceId }) }), [store, runtimeId, kind, instanceId]);
  const snapshot = useSyncExternalStore(signIn.subscribe, signIn.getSnapshot);
  useEffect(() => { void signIn.start(); return () => signIn.stop(); }, [signIn]);
  return { ...snapshot, restart: () => void signIn.start(), choose: (methodId) => void signIn.choose(methodId), submitCode: signIn.submitCode };
}
