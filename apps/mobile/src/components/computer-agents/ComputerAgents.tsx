import { ActivityIndicator } from "react-native";
import type { RuntimeSession } from "@shared/types/remote-access/client/runtimeSession.types";
import type { ConnectedRuntime } from "@/types/connectedRuntime.types";
import { capabilityGate } from "@shared/remote-access/client/runtimeCompatibility";
import { layout } from "@/theme/tokens";
import { agentUpdateLabel } from "@/state/computerAgents";
import { useComputerAgents } from "@/hooks/useComputerAgents";
import { Banner } from "@/components/common/Banner";
import { Inset } from "@/components/common/Inset";
import { ListRow } from "@/components/common/ListRow";
import { ListSection } from "@/components/common/ListSection";
import { ProviderIcon } from "@/components/common/ProviderIcon";
import { StateView } from "@/components/common/StateView";
import { AgentRow } from "./AgentRow";
import { NoraVersionRow } from "./NoraVersionRow";

function AgentLists({ session, computerName }: { session: RuntimeSession; computerName: string }) {
  const { view, loadError, error, refresh, send } = useComputerAgents(session);
  if (!view) return loadError ? <StateView kind="error" title="Couldn’t load agents" message={loadError} onRetry={refresh} /> : <StateView kind="loading" message="Looking for agents…" />;
  const { installed, installable, app, canUpdateApp } = view;
  const updates = installed.filter(({ update }) => update.status === "available");
  return <>
    {error ? <Inset><Banner tone="danger" title="That didn't work" message={error} /></Inset> : null}
    <ListSection header="On this computer" separatorInset={layout.rowIconInset} footer={installed.length ? "You sign in with your own account. It is kept only on this computer." : "No agents are installed yet. Install one below."}>
      {installed.map((agent) => <AgentRow key={agent.kind} session={session} computerName={computerName} agent={agent} />)}
    </ListSection>
    {updates.length ? <ListSection header="Updates" separatorInset={layout.rowIconInset}>
      {updates.map((agent) => <ListRow key={agent.kind} title={`Update ${agent.label}`} subtitle={agentUpdateLabel(agent, true)} leading={<ProviderIcon kind={agent.kind} size={24} />} accessory="chevron"
        onPress={() => send({ kind: "update-providers", providerIds: [agent.kind] })} />)}
    </ListSection> : null}
    {installable.length ? <ListSection header="Install" separatorInset={layout.rowIconInset}>
      {installable.map((agent) => {
        const busy = agent.update.status === "waiting" || agent.update.status === "updating";
        return <ListRow key={agent.kind} title={agent.label} subtitle={agentUpdateLabel(agent, false)} subtitleLines={4} leading={<ProviderIcon kind={agent.kind} size={24} />} accessibilityLabel={`Install ${agent.label}`}
          {...(busy ? { trailing: <ActivityIndicator /> } : { value: "Install", accessory: "chevron", onPress: () => send({ kind: "install-provider", providerId: agent.kind }) })} />;
      })}
    </ListSection> : null}
    {app ? <ListSection header="Nora"><NoraVersionRow app={app} canUpdate={canUpdateApp} computerName={computerName} onUpdate={() => send({ kind: "update-app" })} /></ListSection> : null}
  </>;
}

/** The agents on a computer: which are there, who they are signed in as, and whether they are up to date. */
export function ComputerAgents({ runtime: { session, snapshot: { info }, name } }: { runtime: ConnectedRuntime }) {
  const known = info.status === "ready" ? info.value : null;
  if (!known) return null;
  const gate = [capabilityGate(known, "agents.sign-in"), capabilityGate(known, "software.update")].find(({ enabled }) => !enabled);
  return gate?.reason ? <Inset><Banner tone="neutral" title="Agents" message={gate.reason} /></Inset> : <AgentLists session={session} computerName={name} />;
}
