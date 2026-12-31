import { useState } from "react";
import { AgentSignInDialog } from "@/components/app/dialogs/AgentSignInDialog";
import { useRemoteAgentAccount } from "@/components/app/hooks/useRemoteAgentAccount";
import { describeAgentAccount } from "@/components/app/logic/remote-runtimes/agentAccount";
import { AgentToolIcon } from "@/components/app/shared/Tooling";
import type { RemoteAgentRowProps, RemoteAgentsListProps } from "@/components/app/types/remoteAgents.types";
import { Button } from "@/components/ui/button";

function RemoteAgentRow({ computer, agent }: RemoteAgentRowProps) {
  const { view, reload } = useRemoteAgentAccount(computer.runtimeId, agent);
  const [signingIn, setSigningIn] = useState(false);
  const signedIn = view.status === "ready" && view.account.state === "signed-in";
  return <li className="flex items-center gap-2.5 py-1.5">
    <AgentToolIcon toolId={agent.kind} label="" className="size-4 shrink-0" />
    <span className="min-w-0 flex-1"><span className="block truncate text-xs font-medium">{agent.label}</span>
      <span role="status" className="block text-xs text-muted-foreground">{describeAgentAccount(view)}</span></span>
    {view.status === "error" && <Button type="button" variant="ghost" size="sm" onClick={reload}>Retry</Button>}
    {view.status === "ready" && view.canSignIn && <Button type="button" variant={signedIn ? "ghost" : "outline"} size="sm" onClick={() => setSigningIn(true)}
      aria-label={`${signedIn ? "Switch account for" : "Sign in to"} ${agent.label} on ${computer.name}`}>{signedIn ? "Switch account" : "Sign in"}</Button>}
    {signingIn && <AgentSignInDialog computer={computer} agent={agent} onClose={() => setSigningIn(false)} onSignedIn={reload} />}
  </li>;
}

/** The agents on a connected computer and who each is signed in as. */
export function RemoteAgentsList({ computer, agents }: RemoteAgentsListProps) {
  if (!agents.length) return null;
  return <ul aria-label={`Agents on ${computer.name}`}>
    {agents.map((agent) => <RemoteAgentRow key={`${agent.kind}:${agent.instanceId}`} computer={computer} agent={agent} />)}
  </ul>;
}
