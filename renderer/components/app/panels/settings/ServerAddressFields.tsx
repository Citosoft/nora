import { useId } from "react";
import { Input } from "@/components/ui/input";
import type { ServerAddressFieldsProps } from "@/components/app/types/serverSetup.types";

/** Where to reach a server over SSH. */
export function ServerAddressFields({ value, disabled, help, onChange }: ServerAddressFieldsProps) {
  const id = useId();
  return <>
    <div className="flex gap-3">
      <div className="min-w-0 flex-1 space-y-1">
        <label htmlFor={`${id}-address`} className="text-xs font-medium">SSH address</label>
        <Input id={`${id}-address`} autoFocus autoComplete="off" spellCheck={false} placeholder="user@example.com" value={value.destination} disabled={disabled}
          aria-describedby={`${id}-help`} onChange={(event) => onChange({ ...value, destination: event.target.value })} />
      </div>
      <div className="w-24 space-y-1">
        <label htmlFor={`${id}-port`} className="text-xs font-medium">Port</label>
        <Input id={`${id}-port`} inputMode="numeric" placeholder="22" value={value.port} disabled={disabled} onChange={(event) => onChange({ ...value, port: event.target.value })} />
      </div>
    </div>
    <p id={`${id}-help`} className="text-xs text-muted-foreground">{help}</p>
  </>;
}
