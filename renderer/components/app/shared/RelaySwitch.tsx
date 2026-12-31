import { Button } from "@/components/ui/button";
import { SettingsSwitch } from "@/components/app/panels/settings/settingsUi";
import type { RelaySwitchProps } from "@/components/app/types/remoteAccess.types";
import { NORA_RELAY_NAME } from "@shared/remote-access/constants";

/** Turns Nora Relay on or off for this computer, with Retry after a failure. */
export function RelaySwitch({ controls: { view, error, pending, request } }: RelaySwitchProps) {
  const failed = view ? view.status.status === "error" : error !== null;
  return <>
    {failed && <Button variant="outline" size="sm" disabled={pending} onClick={() => { void request({ kind: view ? "retry" : "view" }); }}>Retry</Button>}
    <SettingsSwitch checked={view?.enabled ?? false} disabled={!view || pending || (!view.signedIn && !view.enabled)} accessibleName={`Enable ${NORA_RELAY_NAME}`}
      onChange={(enabled) => { void request({ kind: enabled ? "enable" : "disable" }); }} />
  </>;
}
