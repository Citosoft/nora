import type { SignInOnComputerOptions } from "@shared/types/remote-access/client/computerWork.types";
import type { AgentAccountsRequest, SignInState } from "@shared/types/remote-access/agentAccounts.types";
import { keepAsking } from "./keepAsking";

const POLL_MS = 1500;

/** Signs in an agent on another computer. Resolves once it is signed in or `signal` gave up on it, and rejects with the reason it failed. */
export async function signInOnComputer({ send, provider, methodId, signal, onStarted, onState, wait }: SignInOnComputerOptions): Promise<void> {
  const ask = async (request: AgentAccountsRequest): Promise<{ signInId: string; state: SignInState }> => {
    const response = await send(request);
    if (response.kind !== "sign-in") throw new Error("That computer returned an unexpected answer.");
    return response;
  };
  let { signInId, state } = await ask({ kind: "start", providerKind: provider.kind, instanceId: provider.instanceId, ...(methodId ? { methodId } : {}) });
  const giveUp = (): void => { ask({ kind: "cancel", signInId }).catch(() => { /* The computer gives up by itself after a while. */ }); };
  if (signal.aborted) return giveUp();
  onStarted(signInId);
  signal.addEventListener("abort", giveUp, { once: true });
  try {
    while (!signal.aborted) {
      onState(state);
      if (state.status === "done") return;
      if (state.status === "failed") throw new Error(state.message);
      ({ state } = await keepAsking(() => signal.aborted ? Promise.resolve({ state }) : ask({ kind: "status", signInId }), () => wait(POLL_MS)));
    }
  } finally { signal.removeEventListener("abort", giveUp); }
}
