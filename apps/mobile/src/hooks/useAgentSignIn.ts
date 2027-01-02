import { useEffect, useMemo, useSyncExternalStore } from "react";
import type { AgentRef, AgentSignIn, AgentSignInSnapshot } from "@shared/types/remote-access/client/computerWork.types";
import type { RuntimeSession } from "@shared/types/remote-access/client/runtimeSession.types";
import { createAgentSignIn } from "@shared/remote-access/client/agentSignIn";
import { errorMessage } from "@shared/remote-access/client/remoteRequestError";

/** Signs in an agent on a computer for as long as the caller is mounted; unmounting abandons it. `onSignedIn` must be stable. */
export function useAgentSignIn(session: RuntimeSession, { kind, instanceId }: AgentRef, onSignedIn: () => void): { snapshot: AgentSignInSnapshot; signIn: AgentSignIn } {
  const signIn = useMemo(() => createAgentSignIn({ agent: { kind, instanceId }, send: (request) => session.client.agentAccounts(request), describeError: errorMessage, onSignedIn,
    wait: (delayMs) => new Promise((resolve) => setTimeout(resolve, delayMs)) }), [instanceId, kind, onSignedIn, session]);
  useEffect(() => { void signIn.start(); return () => signIn.stop(); }, [signIn]);
  return { signIn, snapshot: useSyncExternalStore(signIn.subscribe, signIn.getSnapshot, signIn.getSnapshot) };
}
