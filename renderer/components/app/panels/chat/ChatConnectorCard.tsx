import { BUNDLED_OAUTH_FAMILIES } from "@/components/app/logic/bundledOAuthFamilies";
import { useState } from "react";
import { Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AddConnectorDialog } from "@/components/app/dialogs/AddConnectorDialog";
import { useNativeConversationPorts } from "@/components/app/hooks/useNativeConversationPorts";
import { buildConnectorAccessChoices } from "@/components/app/logic/connectorAccess";
import { chatConnector } from "@/components/app/logic/chatConnector";
import { McpServerLogo } from "@/components/app/panels/settings/McpServerLogo";
import { NoraConnectorActions } from "@/components/app/panels/settings/NoraConnectorActions";
import type { ChatConnectorCardProps } from "@/components/app/types/chatPanels.types";

export function ChatConnectorCard({ service, controls }: ChatConnectorCardProps) {
  const { state } = useNativeConversationPorts();
  const [adding, setAdding] = useState(false);
  const connector = chatConnector(service, controls.connectors ?? [], BUNDLED_OAUTH_FAMILIES);
  const failure = controls.loadError ?? (connector && (controls.failure(connector.id)
    ?? (connector.status === "failed" ? connector.message ?? "Connection failed." : null)));
  const pending = connector && controls.pending(connector.id);
  const action = () => {
    if (!controls.connectors) return controls.loadError
      ? <Button size="sm" variant="outline" onClick={() => controls.refresh()}>Retry</Button>
      : <span role="status">Checking…</span>;
    if (!connector) return <Button size="sm" aria-label={`Connect ${service.name}`} onClick={() => setAdding(true)}>Connect</Button>;
    if (pending === "sign-in" || connector.status === "needs-auth") {
      return <NoraConnectorActions connector={connector} controls={controls} menu={false} />;
    }
    switch (connector.status) {
      case "checking": return <span role="status">Checking…</span>;
      case "connected": return <span role="status" className="inline-flex items-center gap-1 text-foreground"><Check className="size-4" />Connected</span>;
      case "disabled": return <Button size="sm" variant="outline" disabled={!!pending} onClick={() => controls.setEnabled(connector.id, true)}>Enable</Button>;
      case "failed": return <Button size="sm" variant="outline" disabled={!!pending} onClick={() => controls.refresh(connector.id)}>Retry</Button>;
    }
  };
  return <section aria-label={`${service.name} connector`} className="mt-1 w-96 max-w-full rounded-xl border bg-card p-3 text-card-foreground shadow-sm">
    <div className="flex flex-wrap items-center gap-3">
      <McpServerLogo logo={service.logo} />
      <div className="min-w-32 flex-1">
        <h3 className="text-sm font-medium">{service.name}</h3>
        <p className="text-xs text-muted-foreground">{service.summary}</p>
      </div>
      <div className="text-xs text-muted-foreground">{action()}</div>
    </div>
    {failure && <p role="alert" className="mt-2 break-words text-xs text-destructive">{failure}</p>}
    {adding && <AddConnectorDialog open onOpenChange={setAdding} preset={service}
      accessChoices={buildConnectorAccessChoices(state)} onCreate={controls.create} />}
  </section>;
}
