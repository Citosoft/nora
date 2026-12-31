import { useEffect, useState } from "react";
import { ArrowLeft, Plus } from "lucide-react";
import { AddRemoteWorkspaceDialog } from "@/components/app/dialogs/AddRemoteWorkspaceDialog";
import { useRemoteRuntimes, useRemoteRuntimesStore } from "@/components/app/hooks/useRemoteRuntimes";
import { isRemoteOnline, otherComputersNotice } from "@/components/app/logic/remote-runtimes/hosts";
import { ComputerSummary } from "@/components/app/shared/ComputerSummary";
import { ProjectDialogFrame } from "@/components/app/shared/ProjectDialogFrame";
import { ServerSetupForm } from "@/components/app/shared/ServerSetupForm";
import type { ComputerWorkspaceDialogProps } from "@/components/app/types/remoteRuntimes.types";
import type { AddedServer } from "@/components/app/types/serverSetup.types";
import { Button } from "@/components/ui/button";

/** Adds a workspace somewhere else: on a computer already on the account, or on a server set up here first. */
export function ComputerWorkspaceDialog({ open, ...props }: ComputerWorkspaceDialogProps) {
  return open ? <ComputerWorkspaceSteps {...props} /> : null;
}

function ComputerWorkspaceSteps({ onOpenChange, onBack }: Omit<ComputerWorkspaceDialogProps, "open">) {
  const store = useRemoteRuntimesStore();
  const state = useRemoteRuntimes();
  const [chosenId, setChosenId] = useState<string | null>(null);
  const [addingServer, setAddingServer] = useState(false);
  const [added, setAdded] = useState<AddedServer | null>(null);
  const [working, setWorking] = useState(false);
  useEffect(() => { store.refresh(); }, [store]);
  const close = (): void => onOpenChange(false);
  const chosen = state.hosts.find((host) => host.runtime.runtimeId === chosenId);
  if (chosen) return <AddRemoteWorkspaceDialog computer={chosen.runtime} onClose={close} />;

  const signedOut = state.status === "signed-out";
  const server = added && state.hosts.find((host) => host.runtime.runtimeId === added.runtimeId);
  // With no other computer to choose, setting up a server is the only way on.
  const setup = !signedOut && (addingServer || (state.status === "ready" && !state.hosts.length));
  const notice = otherComputersNotice(state);
  if (added) return <ProjectDialogFrame open onOpenChange={onOpenChange} title="Server added" description="Next, choose a folder on it or clone a repository there.">
    <div className="space-y-3 px-5 pb-5">
      {server && <ComputerSummary host={server} />}
      {added.note && <p className="text-xs text-muted-foreground">{added.note}</p>}
    </div>
    <div className="flex shrink-0 justify-end gap-2 border-t border-border bg-muted/30 px-5 py-3">
      <Button type="button" variant="ghost" size="sm" onClick={close}>Not now</Button>
      <Button type="button" size="sm" disabled={!server || !isRemoteOnline(server.runtime)} onClick={() => setChosenId(added.runtimeId)}>Add a workspace</Button>
    </div>
  </ProjectDialogFrame>;
  return <ProjectDialogFrame open onOpenChange={onOpenChange} busy={working} title={setup ? "Set up a server" : "Server or another computer"}
    description={setup ? "Run agents on your own Linux server. Nora installs what it needs over SSH, then you choose a folder there." : "Agents run there and keep working when this computer is off."}>
    <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-5 pb-5">
      {setup ? <ServerSetupForm className="space-y-3" onWorkingChange={setWorking} onAdded={setAdded} /> : <>
        {notice && <p role={state.status === "error" ? "alert" : "status"} className="text-sm text-muted-foreground">{notice}</p>}
        {!signedOut && <div className="divide-y divide-border overflow-hidden rounded-md border border-border">
          {state.hosts.map((host) => <button key={host.runtime.runtimeId} type="button" disabled={!isRemoteOnline(host.runtime)} onClick={() => setChosenId(host.runtime.runtimeId)}
            className="block w-full px-3 py-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring enabled:hover:bg-muted/50 disabled:opacity-60">
            <ComputerSummary host={host} />
          </button>)}
          <button type="button" onClick={() => setAddingServer(true)}
            className="flex w-full items-center gap-2 px-3 py-3 text-left text-sm transition-colors hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring">
            <Plus className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" /><span className="font-medium">Set up a server</span>
          </button>
        </div>}
      </>}
    </div>
    <div className="flex shrink-0 items-center justify-between border-t border-border bg-muted/30 px-5 py-3">
      <Button type="button" variant="ghost" size="sm" disabled={working} onClick={() => { if (addingServer) setAddingServer(false); else onBack(); }}><ArrowLeft className="size-3.5" aria-hidden="true" />Back</Button>
      <Button type="button" variant="ghost" size="sm" disabled={working} onClick={close}>Cancel</Button>
    </div>
  </ProjectDialogFrame>;
}
