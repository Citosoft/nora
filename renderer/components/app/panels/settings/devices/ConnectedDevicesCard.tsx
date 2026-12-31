import { CONNECTED_DEVICES_SETTING } from "@/components/app/constants/deviceSettings";
import { RemoteDeviceList } from "@/components/app/panels/mobile-remote/RemoteDeviceList";
import type { RemoteAccessControlsProps } from "@/components/app/types/remoteAccess.types";
import { NORA_RELAY_NAME } from "@shared/remote-access/constants";
import { SettingsCard, SettingsCardRow } from "../settingsUi";

/** The phones, browsers and computers that reach this one. */
export function ConnectedDevicesCard({ controls: { view, pending, request } }: RemoteAccessControlsProps) {
  return <SettingsCard label={CONNECTED_DEVICES_SETTING}>
    <SettingsCardRow title={CONNECTED_DEVICES_SETTING} description={view && !view.enabled
      ? `Turn on ${NORA_RELAY_NAME} to reach this computer from your phone and other devices.`
      : "Phones, browsers and other computers that signed in to reach this one."} />
    {view?.enabled && <div className="px-5 py-3">
      <RemoteDeviceList devices={view.devices} pending={pending} onDisconnect={(deviceId) => { void request({ kind: "disconnect-device", deviceId }); }} />
    </div>}
  </SettingsCard>;
}
