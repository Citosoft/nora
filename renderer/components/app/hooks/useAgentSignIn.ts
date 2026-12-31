import { useCallback, useEffect, useRef, useState } from "react";
import { useRemoteRuntimesStore } from "@/components/app/hooks/useRemoteRuntimes";
import { readIpcErrorMessage } from "@/components/app/logic/ipcErrorMessage";
import { invalidateModelCatalogs } from "@/components/app/logic/modelCatalogStore";
import { readAgentAccount } from "@/components/app/logic/remote-runtimes/agentAccount";
import { signInOnComputer } from "@/components/app/logic/remote-runtimes/signInOnComputer";
import type { AgentSignInControl, AgentSignInView } from "@/components/app/types/remoteAgents.types";
import type { NativeProvider } from "@shared/ipc/types/personalizationGateway.types";

/** Signs in one agent on another computer for as long as the caller is mounted; unmounting abandons it. */
export function useAgentSignIn(runtimeId: string, { kind, instanceId }: Pick<NativeProvider, "kind" | "instanceId">): AgentSignInControl {
  const store = useRemoteRuntimesStore();
  const [view, setView] = useState<AgentSignInView>({ status: "loading" });
  const [codeError, setCodeError] = useState<string | null>(null);
  /** The attempt on screen; an earlier one no longer changes the view. */
  const attempt = useRef<AbortController | null>(null);
  const signInId = useRef<string | null>(null);

  const begin = useCallback(async (run: (signal: AbortSignal) => Promise<void>): Promise<void> => {
    attempt.current?.abort();
    const controller = new AbortController();
    attempt.current = controller;
    signInId.current = null;
    setCodeError(null);
    setView({ status: "loading" });
    try { await run(controller.signal); }
    catch (cause: unknown) { if (!controller.signal.aborted) setView({ status: "failed", message: readIpcErrorMessage(cause, "The agent could not be signed in. Try again.") }); }
  }, []);
  const signIn = useCallback(async (signal: AbortSignal, methodId?: string): Promise<void> => {
    await signInOnComputer({ send: (request) => store.agentAccounts(runtimeId, request), provider: { kind, instanceId }, methodId, signal,
      onStarted: (id) => { signInId.current = id; }, onState: (state) => { if (!signal.aborted) setView(state); },
      wait: (delayMs) => new Promise((resolve) => setTimeout(resolve, delayMs)) });
    if (!signal.aborted) invalidateModelCatalogs({ kind, instanceId });
  }, [store, runtimeId, kind, instanceId]);
  const restart = useCallback((): void => {
    void begin(async (signal) => {
      const { loginMethods, canSignIn } = await readAgentAccount(store, runtimeId, { kind, instanceId });
      if (signal.aborted) return;
      if (!canSignIn) throw new Error("This agent can only be signed in on that computer, with its own command.");
      if (loginMethods.length > 1) setView({ status: "choosing", methods: loginMethods });
      else await signIn(signal, loginMethods[0]?.id);
    });
  }, [begin, signIn, store, runtimeId, kind, instanceId]);
  useEffect(() => { restart(); return () => attempt.current?.abort(); }, [restart]);

  return {
    view, codeError, restart,
    choose: (methodId) => { void begin((signal) => signIn(signal, methodId)); },
    async submitCode(code) {
      if (!signInId.current) return;
      setCodeError(null);
      try { await store.agentAccounts(runtimeId, { kind: "code", signInId: signInId.current, code }); }
      catch (cause: unknown) { setCodeError(readIpcErrorMessage(cause, "The code could not be sent. Try again.")); }
    }
  };
}
