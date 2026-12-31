import { useMemo } from "react";
import { MonitorSmartphone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useThreadTime } from "@/components/app/hooks/useThreadTime";
import { presentRemoteDevices } from "@/components/app/logic/remote-access/devices";
import type { RemoteDeviceListProps } from "@/components/app/types/remoteAccess.types";

/**
 * Phones, browsers and other computers signed in to this computer since remote access started, with whether each is connected now.
 * Disconnect refuses that device until it signs in to Nora again; the others stay connected.
 */
export function RemoteDeviceList({ devices, pending, onDisconnect }: RemoteDeviceListProps) {
  const now = useThreadTime();
  const rows = useMemo(() => presentRemoteDevices(devices, now), [devices, now]);
  if (!rows.length) return <p className="text-xs text-muted-foreground">None yet. Devices appear here once they sign in.</p>;
  return <ul className="space-y-1">
    {rows.map((row) => <li key={row.id} className="flex items-center gap-2 text-sm">
      <MonitorSmartphone className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
      <span className="min-w-0 flex-1 truncate">{row.label}</span>
      <span className={`flex shrink-0 items-center gap-1.5 text-xs ${row.connected ? "text-emerald-600 dark:text-emerald-400" : "text-muted-foreground"}`}>
        {row.connected && <span className="size-1.5 rounded-full bg-emerald-500" aria-hidden="true" />}{row.status}</span>
      <Button variant="ghost" size="sm" className="h-7 shrink-0 px-2 text-xs text-muted-foreground hover:text-destructive" disabled={pending}
        aria-label={`Disconnect ${row.label}`} tooltip="Disconnect until this device signs in to Nora again" onClick={() => onDisconnect(row.id)}>Disconnect</Button>
    </li>)}
  </ul>;
}
