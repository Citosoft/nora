import type { DesktopLifecycleSettings } from "@shared/appTypes";
import type { RemoteAccessStatus } from "@shared/types/remote-access/remoteAccess.types";

/** Reconnecting counts as active: sleeping during a network drop would stop the relay from ever recovering. */
function isRelayActive(status: RemoteAccessStatus): boolean {
  switch (status.status) {
    case "downloading": case "starting": case "connected": case "reconnecting": return true;
    case "disabled": case "paused": case "error": return false;
  }
}

export function shouldKeepAwake(settings: DesktopLifecycleSettings, relay: RemoteAccessStatus | null): boolean {
  return settings.keepAwakeWithRelay && relay !== null && isRelayActive(relay);
}
