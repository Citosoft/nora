import type { AgentSignIn, AgentSignInDeps, AgentSignInSnapshot } from "@shared/types/remote-access/client/computerWork.types";
import { readAgentAccount } from "./agentAccount";
import { signInOnComputer } from "./signInOnComputer";

const LOADING: AgentSignInSnapshot = { view: { status: "loading" }, codeError: null };

/** Signs in one agent on another computer, for a view that shows each step. `stop` abandons it there too. */
export function createAgentSignIn({ send, agent, wait, describeError, onSignedIn }: AgentSignInDeps): AgentSignIn {
  let snapshot = LOADING;
  const listeners = new Set<() => void>();
  /** The attempt on screen; an earlier one no longer changes the view. */
  let attempt: AbortController | null = null;
  let signInId: string | null = null;

  const publish = (change: Partial<AgentSignInSnapshot>): void => { snapshot = { ...snapshot, ...change }; for (const listener of [...listeners]) listener(); };
  const begin = async (run: (signal: AbortSignal) => Promise<void>): Promise<void> => {
    attempt?.abort();
    const controller = new AbortController();
    attempt = controller;
    signInId = null;
    publish(LOADING);
    try { await run(controller.signal); }
    catch (cause) { if (!controller.signal.aborted) publish({ view: { status: "failed", message: describeError(cause, "The agent could not be signed in. Try again.") } }); }
  };
  const signIn = async (signal: AbortSignal, methodId?: string): Promise<void> => {
    await signInOnComputer({ send, provider: agent, ...(methodId ? { methodId } : {}), signal, wait,
      onStarted: (id) => { signInId = id; }, onState: (view) => { if (!signal.aborted) publish({ view }); } });
    if (!signal.aborted) onSignedIn();
  };

  return {
    getSnapshot: () => snapshot,
    subscribe(listener) { listeners.add(listener); return () => { listeners.delete(listener); }; },
    start: () => begin(async (signal) => {
      const { loginMethods, canSignIn } = await readAgentAccount(send, agent);
      if (signal.aborted) return;
      if (!canSignIn) throw new Error("This agent can only be signed in on that computer, with its own command.");
      if (loginMethods.length > 1) publish({ view: { status: "choosing", methods: loginMethods } });
      else await signIn(signal, loginMethods[0]?.id);
    }),
    choose: (methodId) => begin((signal) => signIn(signal, methodId)),
    async submitCode(code) {
      if (!signInId) return;
      publish({ codeError: null });
      try { await send({ kind: "code", signInId, code }); }
      catch (cause) { publish({ codeError: describeError(cause, "The code could not be sent. Try again.") }); }
    },
    stop() { attempt?.abort(); attempt = null; }
  };
}
