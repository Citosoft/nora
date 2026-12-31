import { useEffect, useState } from "react";
import { Plus, Search } from "lucide-react";
import { useSelectedRemoteHost, useRemoteRuntimes, useRemoteRuntimesStore } from "@/components/app/hooks/useRemoteRuntimes";
import { isRemoteOnline } from "@/components/app/logic/remote-runtimes/hosts";
import { DeviceSelect } from "@/components/app/shared/DeviceSelect";
import { KeybindingTooltip } from "@/components/app/shared/KeybindingTooltip";
import type { WorkspaceSwitcherPanelProps } from "@/components/app/types/workspaceNavigation.types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { LocalWorkspaceList } from "./LocalWorkspaceList";
import { RemoteWorkspaceList } from "./RemoteWorkspaceList";

/** One device's workspaces at a time, starting with the device on screen. Everything in it acts on the chosen device. */
export function WorkspaceSwitcherPanel({ onChoose, onAdd, onAddRemote, ...local }: WorkspaceSwitcherPanelProps) {
  const store = useRemoteRuntimesStore();
  const { hosts, status, message } = useRemoteRuntimes();
  const activeHost = useSelectedRemoteHost();
  const [runtimeId, setRuntimeId] = useState(activeHost?.runtime.runtimeId ?? null);
  const [query, setQuery] = useState("");
  // Opening the switcher is what first connects to other computers, and looks again each time for new ones.
  useEffect(() => { store.refresh(); }, [store]);
  // A computer taken off the account while chosen leaves this one's list.
  const host = hosts.find((entry) => entry.runtime.runtimeId === runtimeId) ?? null;
  return <>
    {!!hosts.length && <div className="mb-2"><DeviceSelect hosts={hosts} runtimeId={host?.runtime.runtimeId ?? null} onChange={setRuntimeId} /></div>}
    <div className="relative mb-2"><Search className="absolute left-2.5 top-2.5 size-4 text-muted-foreground" aria-hidden="true" /><Input autoFocus value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Find a workspace…" aria-label="Search workspaces" className="h-9 pl-8" /></div>
    <div role="group" aria-label={`Workspaces on ${host?.runtime.name ?? "this computer"}`} className="max-h-[55vh] space-y-1 overflow-y-auto">
      {host ? <RemoteWorkspaceList host={host} query={query} onChoose={onChoose} /> : <LocalWorkspaceList {...local} query={query} onChoose={onChoose} />}
    </div>
    {status === "error" && message && <p role="status" className="px-2 py-2 text-xs text-muted-foreground">{message}</p>}
    {host
      ? <Button variant="ghost" className="mt-2 h-9 w-full justify-start text-xs" disabled={!isRemoteOnline(host.runtime)} onClick={() => onChoose(() => onAddRemote(host.runtime))}>
        <Plus className="size-4 shrink-0" aria-hidden="true" /><span className="min-w-0 truncate">Add workspace on {host.runtime.name}</span></Button>
      : <Button variant="ghost" className="mt-2 h-9 w-full justify-start text-xs" tooltip={<KeybindingTooltip label="Add workspace" commandId="open-add-workspace" />} onClick={() => onChoose(onAdd)}>
        <Plus className="size-4" aria-hidden="true" />Add workspace</Button>}
  </>;
}
