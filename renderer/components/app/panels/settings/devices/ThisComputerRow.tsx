import { Button } from "@/components/ui/button";
import { PopoverMenuItem } from "@/components/ui/popover-menu";
import { THIS_COMPUTER_SETTING } from "@/components/app/constants/deviceSettings";
import { useInlineForm } from "@/components/app/hooks/useInlineForm";
import { presentRemoteStatus } from "@/components/app/logic/remote-access/presentation";
import { ComputerNameForm } from "@/components/app/shared/ComputerNameForm";
import type { ThisComputerRowProps } from "@/components/app/types/remoteAccess.types";
import { NORA_RELAY_NAME } from "@shared/remote-access/constants";
import { ComputerMenu } from "./ComputerMenu";
import { ComputerSettingsRow } from "./ComputerSettingsRow";

/** This computer, first in the list. Turning remote access on stays with Nora Relay. */
export function ThisComputerRow({ controls, onOpenRelaySettings }: ThisComputerRowProps) {
  const { form, trigger, open, close } = useInlineForm<"rename">();
  const { view, error } = controls;
  const relay = view ? presentRemoteStatus(view.status) : null;
  const name = view?.runtime?.name;
  const label = name ?? THIS_COMPUTER_SETTING;
  return <ComputerSettingsRow environment="desktop" name={label} searchTitle={THIS_COMPUTER_SETTING} badge={name ? THIS_COMPUTER_SETTING : undefined}
    online={view?.status.status === "connected"} status={`${NORA_RELAY_NAME}: ${relay?.label ?? (error ? "Unavailable" : "Loading…")}`} detail={relay?.detail ?? null}
    nameForm={form && name ? <ComputerNameForm name={name} onSave={(next) => controls.request({ kind: "rename", name: next })} onClose={close} /> : undefined}
    actions={<>
      <Button variant="ghost" size="sm" className="text-xs text-muted-foreground" onClick={onOpenRelaySettings}>{NORA_RELAY_NAME} settings</Button>
      {name && <ComputerMenu name={label} trigger={trigger}><PopoverMenuItem onSelect={() => open("rename")}>Rename</PopoverMenuItem></ComputerMenu>}
    </>}>
    {error && error !== relay?.detail && <p role="alert" className="text-xs text-destructive">{error}</p>}
  </ComputerSettingsRow>;
}
