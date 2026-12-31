import { Button } from "@/components/ui/button";
import { useRemoteRuntimesStore } from "@/components/app/hooks/useRemoteRuntimes";
import { canRemoveComputer, landingWorkspaceId } from "@/components/app/logic/remote-runtimes/hosts";
import { ComputerSummary } from "@/components/app/shared/ComputerSummary";
import { RenameComputer } from "@/components/app/shared/RenameComputer";
import { RemoveRemoteComputer } from "@/components/app/sidebar/devices/RemoveRemoteComputer";
import type { OtherComputerRowProps } from "@/components/app/types/remoteRuntimes.types";

/** Another computer and what can be done with it from the device popout. Updating is done in Settings → Updates. */
export function OtherComputerRow({ host, onClose, onUpdate }: OtherComputerRowProps) {
  const store = useRemoteRuntimesStore();
  const { runtimeId, name, update } = host.runtime;
  const workspaceId = landingWorkspaceId(host);
  return <div role="group" aria-label={name} className="py-2">
    <ComputerSummary host={host} />
    <div className="mt-1 flex flex-wrap items-start pl-4">
      {workspaceId && <Button variant="ghost" size="sm" className="h-7 px-2 text-xs" aria-label={`Open ${name}`}
        onClick={() => { onClose(); store.open(runtimeId, workspaceId); }}>Open</Button>}
      {update && <Button variant="ghost" size="sm" className="h-7 px-2 text-xs" aria-label={`Update Nora on ${name}`} onClick={onUpdate}>Update to {update.to}…</Button>}
      <RenameComputer name={name} onRename={async (next) => { await store.rename(runtimeId, next); return true; }} />
      {canRemoveComputer(host.runtime) && <RemoveRemoteComputer runtime={host.runtime} />}
    </div>
  </div>;
}
