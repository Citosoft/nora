import { useState } from "react";
import { ChevronDown, Folder } from "lucide-react";
import { AddRemoteWorkspaceDialog } from "@/components/app/dialogs/AddRemoteWorkspaceDialog";
import { useSelectedRemoteHost } from "@/components/app/hooks/useRemoteRuntimes";
import { useRemoteFocusedWorkspace } from "@/components/app/hooks/useRemoteFocusedWorkspace";
import { RemoteComputerBadge } from "@/components/app/panels/remote-runtimes/RemoteComputerBadge";
import { WorkspaceAvatar } from "@/components/app/shared/WorkspaceAvatar";
import type { AddRemoteWorkspaceDialogProps } from "@/components/app/types/remoteRuntimes.types";
import type { WorkspaceSwitcherProps } from "@/components/app/types/workspaceNavigation.types";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { WorkspaceSwitcherPanel } from "./WorkspaceSwitcherPanel";

export function WorkspaceSwitcher({ collapsed, ...lists }: WorkspaceSwitcherProps) {
  const [open, setOpen] = useState(false);
  const [addingOn, setAddingOn] = useState<AddRemoteWorkspaceDialogProps["computer"] | null>(null);
  const remoteHost = useSelectedRemoteHost();
  const remoteWorkspace = useRemoteFocusedWorkspace(remoteHost);
  const active = remoteHost ? undefined : lists.workspaces.find((entry) => entry.project.id === lists.activeId);
  const label = remoteHost ? remoteWorkspace?.name : active?.project.name;
  // A computer's own Personal already goes by the computer's name.
  const computerName = remoteHost && remoteWorkspace?.kind !== "personal" ? remoteHost.runtime.name : null;
  const choose = (action: () => void) => { setOpen(false); action(); };
  return <><Popover open={open} onOpenChange={setOpen}>
    <PopoverTrigger asChild><Button variant="ghost" size={collapsed ? "icon" : "default"} className={collapsed ? "size-9" : "h-11 min-w-0 flex-1 justify-start px-2 text-sm"} aria-label="Switch workspace" tooltip={collapsed ? (computerName ? `${label ?? "Workspace"} on ${computerName}` : label ?? "Workspaces") : undefined}>
      {remoteHost && remoteWorkspace ? <WorkspaceAvatar workspace={remoteWorkspace} runtimeId={remoteHost.runtime.runtimeId} logoStyle="plain" />
        : active ? <WorkspaceAvatar workspace={active.project} logoStyle="plain" /> : <Folder className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />}
      {!collapsed && <><span className="min-w-0 flex-1 truncate text-left">{label ?? "Choose workspace"}</span>{computerName && <span className="min-w-0 max-w-[45%] shrink-0"><RemoteComputerBadge name={computerName} /></span>}<ChevronDown className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" /></>}
    </Button></PopoverTrigger>
    <PopoverContent side={collapsed ? "right" : "bottom"} align="start" className="w-80 p-2" aria-label="Workspaces">
      <WorkspaceSwitcherPanel {...lists} onChoose={choose} onAddRemote={setAddingOn} />
    </PopoverContent>
  </Popover>
    {addingOn && <AddRemoteWorkspaceDialog computer={addingOn} onClose={() => setAddingOn(null)} />}
  </>;
}
