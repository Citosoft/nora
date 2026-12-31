import { type FormEvent, useState } from "react";
import { readServerTarget } from "@/components/app/logic/remote-runtimes/serverTarget";
import type { ServerAddressFormProps } from "@/components/app/types/softwareUpdates.types";
import { Button } from "@/components/ui/button";
import { ServerAddressFields } from "../ServerAddressFields";

/** Asks where a server is, when this computer does not know or what it knew no longer works. */
export function ServerAddressForm({ name, target, onSubmit, onClose }: ServerAddressFormProps) {
  const [address, setAddress] = useState({ destination: target?.destination ?? "", port: target?.port?.toString() ?? "" });
  const [error, setError] = useState<string | null>(null);
  const submit = (event: FormEvent): void => {
    event.preventDefault();
    const read = readServerTarget(address.destination, address.port);
    if (read.ok) onSubmit(read.target); else setError(read.message);
  };
  return <form className="space-y-3" aria-label={`Address of ${name}`} onSubmit={submit}>
    <ServerAddressFields value={address} disabled={false} onChange={(next) => { setAddress(next); setError(null); }} help="This computer updates it over SSH, as the user Nora runs as there." />
    {error && <p role="alert" className="text-xs text-destructive">{error}</p>}
    <div className="flex justify-end gap-1">
      <Button type="button" variant="ghost" size="sm" onClick={onClose}>Cancel</Button>
      <Button type="submit" variant="outline" size="sm" disabled={!address.destination.trim()}>Update</Button>
    </div>
  </form>;
}
