import { Check } from "lucide-react";
import { useSelectedRemoteHost, useRemoteRuntimesStore } from "@/components/app/hooks/useRemoteRuntimes";
import { useRemoteFocusedWorkspace } from "@/components/app/hooks/useRemoteFocusedWorkspace";
import { isRemoteOnline, remoteHostStatus } from "@/components/app/logic/remote-runtimes/hosts";
import { listedWorkspaces } from "@/components/app/logic/remote-runtimes/ownWorkspaces";
import { matchingWorkspaces } from "@/components/app/logic/workspace-navigation/switcher";
import { WorkspaceAvatar } from "@/components/app/shared/WorkspaceAvatar";
import type { RemoteWorkspaceListProps } from "@/components/app/types/remoteRuntimes.types";

/** The workspaces on one of the account's other computers. */
export function RemoteWorkspaceList({ host, query, onChoose }: RemoteWorkspaceListProps) {
  const store = useRemoteRuntimesStore();
  const activeHost = useSelectedRemoteHost();
  const activeWorkspace = useRemoteFocusedWorkspace(activeHost);
  const { runtime: { runtimeId, name }, content } = host;
  const status = remoteHostStatus(host);
  const online = isRemoteOnline(host.runtime);
  const workspaces = matchingWorkspaces(listedWorkspaces(content?.boot.workspaces ?? []), query);
  return <>
    {status && <p role="status" className="px-2 py-1 text-xs text-muted-foreground"><span className="font-medium">{status.label}</span> {status.detail}</p>}
    {workspaces.map((entry) => {
      const active = runtimeId === activeHost?.runtime.runtimeId && entry.id === activeWorkspace?.id;
      return <button type="button" key={entry.id} disabled={!online} aria-current={active ? "page" : undefined}
        onClick={() => onChoose(() => store.open(runtimeId, entry.id))}
        className={`flex w-full items-center gap-2 rounded-md px-2 py-2 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50 ${active ? "bg-secondary" : "enabled:hover:bg-muted"}`}>
        <WorkspaceAvatar workspace={entry} runtimeId={runtimeId} logoStyle="plain" />
        <span className="min-w-0 flex-1"><span className="block truncate text-sm">{entry.name}</span>
          <span className="block truncate text-[10px] text-muted-foreground">{entry.workspace.path}</span></span>
        {active && <Check className="size-3.5 shrink-0" aria-hidden="true" />}
      </button>;
    })}
    {content && !workspaces.length && <p className="px-2 py-4 text-xs text-muted-foreground">{query.trim() ? `No matching workspaces on ${name}.` : `No workspaces on ${name} yet.`}</p>}
  </>;
}
