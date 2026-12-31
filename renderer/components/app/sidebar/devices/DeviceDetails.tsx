import { useEffect } from "react";
import { Monitor, Plus, RefreshCw, Settings } from "lucide-react";
import { ADD_SERVER_SETTING, CONNECTED_DEVICES_SETTING } from "@/components/app/constants/deviceSettings";
import { useRemoteAccess } from "@/components/app/hooks/useRemoteAccess";
import { useRemoteRuntimes, useRemoteRuntimesStore } from "@/components/app/hooks/useRemoteRuntimes";
import { useWorkspaceSidebarPorts } from "@/components/app/hooks/useWorkspaceSidebarPorts";
import { presentRemoteStatus } from "@/components/app/logic/remote-access/presentation";
import { otherComputersNotice } from "@/components/app/logic/remote-runtimes/hosts";
import { RemoteDeviceList } from "@/components/app/panels/mobile-remote/RemoteDeviceList";
import { RenameComputer } from "@/components/app/shared/RenameComputer";
import { RelaySwitch } from "@/components/app/shared/RelaySwitch";
import type { DeviceDetailsProps } from "@/components/app/types/remoteRuntimes.types";
import { Button } from "@/components/ui/button";
import { NORA_RELAY_NAME } from "@shared/remote-access/constants";
import { OtherComputerRow } from "./OtherComputerRow";

const HEADING = "text-xs font-medium text-muted-foreground";

/** The everyday part of Settings → Devices. It is mounted only while open, so nothing is watched in the background. */
export function DeviceDetails({ onClose }: DeviceDetailsProps) {
  const store = useRemoteRuntimesStore();
  const state = useRemoteRuntimes();
  const controls = useRemoteAccess();
  const { onOpenDevicesSettings, onOpenUpdatesSettings } = useWorkspaceSidebarPorts();
  useEffect(() => { store.refresh(); }, [store]);
  const { view, error } = controls;
  const relay = view ? presentRemoteStatus(view.status) : null;
  const notice = otherComputersNotice(state);
  const openSettings = (title?: string) => { onClose(); onOpenDevicesSettings(title); };
  return <>
    <div className="max-h-[60vh] divide-y divide-border/40 overflow-y-auto px-4">
      <section aria-label="This computer" className="py-3">
        <div className="flex items-center gap-2 text-sm">
          <Monitor className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          <div className="min-w-0 flex-1">
            <p className="truncate font-medium">{view?.runtime?.name ?? "This computer"}</p>
            <p role="status" className="text-xs text-muted-foreground">{NORA_RELAY_NAME}: {relay?.label ?? (error ? "Unavailable" : "Loading…")}</p>
          </div>
          <RelaySwitch controls={controls} />
        </div>
        {view?.runtime && <div className="mt-1 flex pl-4"><RenameComputer name={view.runtime.name} onRename={(name) => controls.request({ kind: "rename", name })} /></div>}
        {relay?.detail && <p className="mt-1 pl-6 text-xs text-muted-foreground">{relay.detail}</p>}
        {error && error !== relay?.detail && <p role="alert" className="mt-1 pl-6 text-xs text-destructive">{error}</p>}
      </section>
      <section aria-label="Your other computers" className="py-3">
        <div className="flex items-center justify-between">
          <h2 className={HEADING}>Your other computers</h2>
          <Button variant="ghost" size="icon" className="-mr-1.5 size-7 text-muted-foreground" aria-label="Refresh your other computers" tooltip="Refresh"
            disabled={state.status === "loading" || state.status === "signed-out"} onClick={store.refresh}>
            <RefreshCw className="size-3.5" aria-hidden="true" /></Button>
        </div>
        {notice && <p role={state.status === "error" ? "alert" : "status"} className={`py-1 text-xs ${state.status === "error" ? "text-destructive" : "text-muted-foreground"}`}>{notice}</p>}
        {state.hosts.map((host) => <OtherComputerRow key={host.runtime.runtimeId} host={host} onClose={onClose} onUpdate={() => { onClose(); onOpenUpdatesSettings(); }} />)}
      </section>
      {view?.enabled && <section aria-label={CONNECTED_DEVICES_SETTING} className="space-y-2 py-3">
        <h2 className={HEADING}>{CONNECTED_DEVICES_SETTING}</h2>
        <RemoteDeviceList devices={view.devices} pending={controls.pending} onDisconnect={(deviceId) => { void controls.request({ kind: "disconnect-device", deviceId }); }} />
      </section>}
    </div>
    <div className="flex items-center justify-between border-t border-border/60 p-2">
      <Button variant="ghost" size="sm" className="h-8 gap-2 text-xs" disabled={state.status === "signed-out"} onClick={() => openSettings(ADD_SERVER_SETTING)}><Plus className="size-3.5" aria-hidden="true" />{ADD_SERVER_SETTING}</Button>
      <Button variant="ghost" size="sm" className="h-8 gap-2 text-xs" onClick={() => openSettings()}><Settings className="size-3.5" aria-hidden="true" />Device settings</Button>
    </div>
  </>;
}
