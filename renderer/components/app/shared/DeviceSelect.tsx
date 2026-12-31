import { ComputerIcon } from "@/components/app/shared/ComputerIcon";
import { remoteHostStatus } from "@/components/app/logic/remote-runtimes/hosts";
import type { DeviceLabelProps, DeviceSelectProps, RemoteHost } from "@/components/app/types/remoteRuntimes.types";
import { Select } from "@/components/ui/select";

const THIS_COMPUTER = "this-computer";

const connectionStatus = (host: RemoteHost): string | null => remoteHostStatus(host)?.label ?? null;

/** Chooses one of the account's devices; it opens nothing by itself. Devices with a `problemOf` cannot be chosen. */
export function DeviceSelect({ id, hosts, runtimeId, disabled, problemOf, onChange }: DeviceSelectProps) {
  return <Select id={id} aria-label="Device" disabled={disabled} className="h-9 w-full text-sm" value={runtimeId ?? THIS_COMPUTER}
    onChange={(event) => onChange(event.target.value === THIS_COMPUTER ? null : event.target.value)}>
    <option value={THIS_COMPUTER}><DeviceLabel environment="desktop" name="This computer" status={null} /></option>
    {hosts.map((host) => <option key={host.runtime.runtimeId} value={host.runtime.runtimeId} disabled={!!problemOf?.(host)}>
      <DeviceLabel environment={host.runtime.environment} name={host.runtime.name} status={(problemOf ?? connectionStatus)(host)} />
    </option>)}
  </Select>;
}

function DeviceLabel({ environment, name, status }: DeviceLabelProps) {
  return <span className="flex min-w-0 items-center gap-2">
    <ComputerIcon environment={environment} className="size-4 shrink-0 text-muted-foreground" /><span className="min-w-0 truncate">{name}</span>
    {status && <span className="shrink-0 text-xs text-muted-foreground">{status}</span>}
  </span>;
}
