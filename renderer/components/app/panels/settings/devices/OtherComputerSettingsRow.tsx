import { useId, useState } from "react";
import { ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PopoverMenuItem } from "@/components/ui/popover-menu";
import { useInlineForm } from "@/components/app/hooks/useInlineForm";
import { useRemoteRuntimesStore } from "@/components/app/hooks/useRemoteRuntimes";
import { canRemoveComputer, isRemoteOnline, presentOtherComputer } from "@/components/app/logic/remote-runtimes/hosts";
import { AgentInstallList } from "@/components/app/shared/AgentInstallList";
import { ComputerNameForm } from "@/components/app/shared/ComputerNameForm";
import { RemoveComputerForm } from "@/components/app/shared/RemoveComputerForm";
import type { OtherComputerSettingsRowProps } from "@/components/app/types/remoteRuntimes.types";
import { ComputerMenu } from "./ComputerMenu";
import { ComputerSettingsRow } from "./ComputerSettingsRow";
import { RemoteAgentsList } from "./RemoteAgentsList";

/** Another computer or server. Its agents' accounts stay folded away until asked for. */
export function OtherComputerSettingsRow({ host, onOpenUpdates }: OtherComputerSettingsRowProps) {
  const store = useRemoteRuntimesStore();
  const { form, trigger, open, close } = useInlineForm<"rename" | "remove">();
  const [showAgents, setShowAgents] = useState(false);
  const agentsId = useId();
  const { runtime, content } = host;
  const { runtimeId, name, environment, update } = runtime;
  const { status, detail } = presentOtherComputer(host);
  const online = isRemoteOnline(runtime);
  const needsAgent = online && runtime.offers.software && content !== null && content.boot.providers.length === 0;
  const agents = online ? content?.boot.providers ?? [] : [];
  return <ComputerSettingsRow environment={environment} name={name} online={online} status={status} detail={detail}
    nameForm={form === "rename" ? <ComputerNameForm name={name} onSave={async (next) => { await store.rename(runtimeId, next); return true; }} onClose={close} /> : undefined}
    actions={<>
      {update && <Button variant="outline" size="sm" aria-label={`Update Nora on ${name}`} onClick={onOpenUpdates}>Update available</Button>}
      {agents.length > 0 && <Button variant="ghost" size="sm" className="text-xs text-muted-foreground" aria-expanded={showAgents} aria-controls={showAgents ? agentsId : undefined} aria-label={`Agent accounts on ${name}`}
        onClick={() => setShowAgents(!showAgents)}>Agent accounts<ChevronDown className={`size-3.5 transition-transform ${showAgents ? "rotate-180" : ""}`} aria-hidden="true" /></Button>}
      <ComputerMenu name={name} trigger={trigger}>
        <PopoverMenuItem onSelect={() => open("rename")}>Rename</PopoverMenuItem>
        {canRemoveComputer(runtime) && <PopoverMenuItem destructive onSelect={() => open("remove")}>Remove…</PopoverMenuItem>}
      </ComputerMenu>
    </>}>
    {form === "remove" && <RemoveComputerForm runtime={runtime} onClose={close} />}
    {needsAgent && <div className="space-y-1">
      <p className="text-xs text-muted-foreground">No coding agent is installed here yet. Install one, then sign in to it.</p>
      {/* Its account is shown as soon as it is installed, because signing in comes next. */}
      <AgentInstallList runtime={runtime} onInstall={() => setShowAgents(true)} />
    </div>}
    {showAgents && agents.length > 0 && <div id={agentsId}><RemoteAgentsList computer={runtime} agents={agents} /></div>}
  </ComputerSettingsRow>;
}
