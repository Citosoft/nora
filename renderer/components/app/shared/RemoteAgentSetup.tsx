import { AgentInstallList } from "@/components/app/shared/AgentInstallList";
import type { RemoteAgentSetupProps } from "@/components/app/types/softwareUpdates.types";

/** Stands in for the composer while the computer on screen has no coding agent. */
export function RemoteAgentSetup({ runtime, purpose }: RemoteAgentSetupProps) {
  const { name, offers } = runtime;
  return <section aria-label={`Set up ${name}`} className="space-y-2 rounded-lg border bg-card p-3 text-sm">
    <div className="space-y-0.5">
      <p className="font-medium">{name} has no coding agent yet</p>
      <p className="text-xs text-muted-foreground">{offers.software ? `Install one ${purpose}. You sign in to it afterwards, from here.` : `Install one on ${name}, then restart Nora there ${purpose}. Updating Nora there lets you do it from here.`}</p>
    </div>
    {offers.software && <AgentInstallList runtime={runtime} />}
  </section>;
}
