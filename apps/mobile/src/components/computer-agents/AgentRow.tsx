import { useState } from "react";
import type { RuntimeSession } from "@shared/types/remote-access/client/runtimeSession.types";
import type { ComputerAgent } from "@/types/computerAgents.types";
import { describeAgentAccount } from "@shared/remote-access/client/agentAccount";
import { DEFAULT_PROVIDER_INSTANCE } from "@shared/providers/providerKinds";
import { agentUpdateLabel } from "@/state/computerAgents";
import { useAgentAccount } from "@/hooks/useAgentAccount";
import { BottomSheet } from "@/components/common/BottomSheet";
import { ListRow } from "@/components/common/ListRow";
import { ProviderIcon } from "@/components/common/ProviderIcon";
import { AgentSignInSteps } from "./AgentSignInSteps";

interface AgentRowProps { session: RuntimeSession; computerName: string; agent: ComputerAgent }

/** An installed agent: who it is signed in as, with signing in a tap away. */
export function AgentRow({ session, computerName, agent }: AgentRowProps) {
  const ref = { kind: agent.kind, instanceId: DEFAULT_PROVIDER_INSTANCE };
  const { view, refresh } = useAgentAccount(session, ref);
  const [signingIn, setSigningIn] = useState(false);
  const canSignIn = view.status === "ready" && view.canSignIn;
  const signedOut = canSignIn && view.account.state === "signed-out";
  const progress = agent.update.status === "available" ? null : agentUpdateLabel(agent, true);
  return <>
    <ListRow title={agent.label} subtitle={[describeAgentAccount(view), progress].filter(Boolean).join("\n")} subtitleLines={4} leading={<ProviderIcon kind={agent.kind} size={24} />}
      {...(signedOut ? { value: "Sign in" } : {})}
      {...(canSignIn ? { accessory: "chevron", accessibilityHint: signedOut ? "Signs in" : "Signs in again or with another account", onPress: () => setSigningIn(true) } : {})} />
    <BottomSheet visible={signingIn} title={`Sign in to ${agent.label}`} onClose={() => setSigningIn(false)}>
      <AgentSignInSteps session={session} agent={ref} label={agent.label} computerName={computerName} onSignedIn={refresh} onClose={() => setSigningIn(false)} />
    </BottomSheet>
  </>;
}
