import type { RemoteAgentAccount } from "@/components/app/types/remoteAgents.types";
import type { RemoteRuntimesStore } from "@/components/app/types/remoteRuntimes.types";
import type { NativeProvider } from "@shared/ipc/types/personalizationGateway.types";

export async function readAgentAccount(store: Pick<RemoteRuntimesStore, "agentAccounts">, runtimeId: string,
  { kind, instanceId }: Pick<NativeProvider, "kind" | "instanceId">): Promise<Extract<RemoteAgentAccount, { status: "ready" }>> {
  const response = await store.agentAccounts(runtimeId, { kind: "read", providerKind: kind, instanceId });
  if (response.kind !== "account") throw new Error("That computer returned an unexpected answer.");
  const { account, loginMethods, canSignIn } = response;
  return { status: "ready", account, loginMethods, canSignIn };
}

export function describeAgentAccount(view: RemoteAgentAccount): string {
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
