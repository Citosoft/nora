import type { AgentAccountView, AgentRef, SendAgentRequest } from "@shared/types/remote-access/client/computerWork.types";

/** Who an agent on another computer is signed in as, and how it can be signed in. */
export async function readAgentAccount(send: SendAgentRequest, { kind, instanceId }: AgentRef): Promise<Extract<AgentAccountView, { status: "ready" }>> {
  const response = await send({ kind: "read", providerKind: kind, instanceId });
  if (response.kind !== "account") throw new Error("That computer returned an unexpected answer.");
  const { account, loginMethods, canSignIn } = response;
  return { status: "ready", account, loginMethods, canSignIn };
}

export function describeAgentAccount(view: AgentAccountView): string {
  switch (view.status) {
    case "loading": return "Checking…";
    case "error": return view.message;
    case "ready": switch (view.account.state) {
      case "signed-in": return view.account.label ? `${view.account.method} · ${view.account.label}` : view.account.method;
      case "signed-out": return view.canSignIn ? "Signed out" : "Signed out. Sign in on that computer with its own command.";
      case "unknown": return "Sign-in status unavailable";
    }
  }
}
