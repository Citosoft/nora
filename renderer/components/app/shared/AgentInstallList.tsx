import { Loader2 } from "lucide-react";
import { useSoftwareUpdates, useSoftwareUpdatesStore } from "@/components/app/hooks/useSoftwareUpdates";
import { AgentToolIcon } from "@/components/app/shared/Tooling";
import type { AgentInstallListProps } from "@/components/app/types/softwareUpdates.types";
import { Button } from "@/components/ui/button";

/** The coding agents Nora can install on another computer that has none yet. */
export function AgentInstallList({ runtime: { runtimeId, name }, onInstall }: AgentInstallListProps) {
  const store = useSoftwareUpdatesStore();
  const read = useSoftwareUpdates().computers.get(runtimeId);
  const agents = read?.software?.providers.filter(({ installed }) => !installed) ?? [];
  if (!agents.length) {
    return <p role={read?.error ? "alert" : "status"} className={`text-xs ${read?.error ? "text-destructive" : "text-muted-foreground"}`}>
      {read?.error ?? (read?.software ? `Nora cannot install a coding agent on ${name} by itself. Install one there, then check again in Settings → Updates.` : "Checking what can be installed…")}</p>;
  }
  return <ul aria-label={`Agents to install on ${name}`}>
    {agents.map(({ id, label, update }) => {
      const working = update.status === "waiting" || update.status === "updating";
      const button = update.status === "failed" ? "Try again" : "Install";
      return <li key={id} className="flex items-center gap-2.5 py-1.5">
        <AgentToolIcon toolId={id} label="" connection={null} className="size-4 shrink-0" />
        <span className="min-w-0 flex-1"><span className="block truncate text-xs font-medium">{label}</span>
          {update.status === "failed" && <span role="alert" className="block text-xs text-destructive">{update.message}</span>}</span>
        {working ? <span role="status" className="flex items-center gap-1.5 text-xs text-muted-foreground"><Loader2 className="size-3 animate-spin motion-reduce:animate-none" aria-hidden="true" />{update.status === "waiting" ? "Waiting its turn" : "Installing…"}</span>
          : <Button type="button" variant="outline" size="sm" aria-label={`${button}: ${label} on ${name}`} onClick={() => { store.installProvider(runtimeId, id); onInstall?.(); }}>{button}</Button>}
      </li>;
    })}
  </ul>;
}
