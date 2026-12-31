import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { useRemoteRuntimesStore } from "@/components/app/hooks/useRemoteRuntimes";
import { readIpcErrorMessage } from "@/components/app/logic/ipcErrorMessage";
import { removalEffect } from "@/components/app/logic/remote-runtimes/hosts";
import type { RemoveComputerFormProps } from "@/components/app/types/remoteRuntimes.types";

/** Confirms taking a computer off the account, in place because a dialog would close the devices popout around it. */
export function RemoveComputerForm({ runtime: { runtimeId, name, environment, canUninstall }, onClose }: RemoveComputerFormProps) {
  const store = useRemoteRuntimesStore();
  const explanationId = useId();
  const [uninstall, setUninstall] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const remove = async () => {
    setRemoving(true);
    setError(null);
    try { await store.remove(runtimeId, uninstall); }
    catch (cause) { setError(readIpcErrorMessage(cause, `${name} could not be removed.`)); }
    finally { setRemoving(false); }
  };
  return <div role="group" aria-label={`Remove ${name}?`} className="space-y-2 rounded-md border border-border p-2">
    <p id={explanationId} className="text-xs text-muted-foreground">{removalEffect(name, environment, uninstall)}</p>
    {canUninstall && <label className="flex items-center gap-2 text-xs">
      <input type="checkbox" className="size-3.5 shrink-0 accent-primary" checked={uninstall} disabled={removing} onChange={(event) => setUninstall(event.target.checked)} />
      Also uninstall Nora from the server
    </label>}
    {error && <p role="alert" className="text-xs text-destructive">{error}</p>}
    <div className="flex justify-end gap-1">
      <Button autoFocus variant="ghost" size="sm" className="h-7 text-xs" disabled={removing} onClick={onClose}>Cancel</Button>
      <Button variant="outline" size="sm" className="h-7 text-xs text-destructive" disabled={removing} aria-describedby={explanationId}
        onClick={() => void remove()}>{removing ? "Removing…" : uninstall ? "Uninstall and remove" : "Remove"}</Button>
    </div>
  </div>;
}
