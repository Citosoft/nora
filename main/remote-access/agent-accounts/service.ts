import { ProviderSignInError } from "@main/execution/signInError";
import type { AgentAccounts, AgentAccountsDeps, AgentSignIn } from "@main/types/remote-access/agentAccounts.types";
import type { AgentAccountsRequest, AgentAccountsResponse } from "@shared/types/remote-access/agentAccounts.types";
import { RuntimeFailure } from "../http/failure";

/** Finished sign-ins stay answerable for a client that lost its connection meanwhile. */
const REMEMBERED = 16;

export function createAgentAccounts({ host, nextId, timeoutMs }: AgentAccountsDeps): AgentAccounts {
  const signIns = new Map<string, AgentSignIn>();
  const underWay = (entry: AgentSignIn): boolean => entry.state.status !== "done" && entry.state.status !== "failed";
  const find = (signInId: string): AgentSignIn => {
    const entry = signIns.get(signInId);
    if (!entry) throw new RuntimeFailure("not-found", "This sign-in is no longer known here. Start again.");
    return entry;
  };
  const answer = (signInId: string): AgentAccountsResponse => ({ kind: "sign-in", signInId, state: find(signInId).state });

  const read = async ({ providerKind, instanceId }: Extract<AgentAccountsRequest, { kind: "read" }>): Promise<AgentAccountsResponse> => {
    const result = await host.account({ schemaVersion: 1, environmentId: host.environmentId, providerKind, instanceId, action: { kind: "read" } });
    if (result.kind === "unavailable") throw new RuntimeFailure("unavailable", result.message);
    if (result.kind !== "account") throw new RuntimeFailure("unavailable", "This agent's account could not be read.");
    return { kind: "account", account: result.account, loginMethods: result.loginMethods, canSignIn: host.canSignIn(providerKind, instanceId) };
  };
  const start = ({ providerKind, instanceId, methodId }: Extract<AgentAccountsRequest, { kind: "start" }>): AgentAccountsResponse => {
    if (!host.canSignIn(providerKind, instanceId)) throw new RuntimeFailure("unavailable", "This agent can only be signed in on that computer.");
    const agent = JSON.stringify([providerKind, instanceId]);
    for (const other of signIns.values()) if (other.agent === agent && underWay(other)) other.controller.abort();
    const signInId = nextId();
    const controller = new AbortController();
    let submitCode: AgentSignIn["submitCode"] = () => {};
    const code = new Promise<string>((resolve) => { submitCode = resolve; });
    const entry: AgentSignIn = { agent, state: { status: "starting" }, controller, submitCode: (value) => submitCode(value) };
    signIns.set(signInId, entry);
    for (const old of [...signIns.keys()].slice(0, -REMEMBERED)) { signIns.get(old)?.controller.abort(); signIns.delete(old); }
    const expiry = setTimeout(() => controller.abort(), timeoutMs);
    expiry.unref();
    host.signIn(providerKind, instanceId, { methodId, signal: controller.signal, code, onPrompt: (prompt) => { entry.state = { status: "waiting", prompt }; } })
      .then(() => { entry.state = { status: "done" }; }, (error: unknown) => {
        entry.state = { status: "failed", message: controller.signal.aborted ? "The sign-in was cancelled or ran out of time. Start again."
          : error instanceof ProviderSignInError ? error.message : "The agent could not be signed in. Try again." };
      }).finally(() => clearTimeout(expiry));
    return answer(signInId);
  };
  return {
    async handle(request) {
      switch (request.kind) {
        case "read": return read(request);
        case "start": return start(request);
        case "status": return answer(request.signInId);
        case "code": {
          const entry = find(request.signInId);
          if (entry.state.status !== "waiting" || !entry.state.prompt.acceptsCode) throw new RuntimeFailure("conflict", "This sign-in is not waiting for a code.");
          entry.state = { status: "checking" };
          entry.submitCode(request.code);
          return answer(request.signInId);
        }
        case "cancel": find(request.signInId).controller.abort(); return answer(request.signInId);
      }
    },
    close() { for (const { controller } of signIns.values()) controller.abort(); }
  };
}
