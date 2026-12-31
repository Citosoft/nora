import { type FormEvent, useState } from "react";
import { Button } from "@/components/ui/button";
import { useServerSetup } from "@/components/app/hooks/useServerSetup";
import { readServerTarget } from "@/components/app/logic/remote-runtimes/serverTarget";
import { ServerAddressFields } from "@/components/app/panels/settings/ServerAddressFields";
import { ServerSetupProgress } from "@/components/app/panels/settings/ServerSetupProgress";
import type { ServerAddress, ServerSetupFormProps } from "@/components/app/types/serverSetup.types";

const EMPTY: ServerAddress = { destination: "", port: "" };

/** Adds a server using this computer's own SSH access to it, installing Nora there once the user agrees. Mount it afresh for each server. */
export function ServerSetupForm({ className, onWorkingChange, onAdded }: ServerSetupFormProps) {
  const { state, step, run, fail, cancel, reset } = useServerSetup();
  const [address, setAddress] = useState(EMPTY);
  const working = state.status === "working";
  const add = async (target: Parameters<typeof run>[0]): Promise<void> => {
    onWorkingChange?.(true);
    const outcome = await run(target);
    onWorkingChange?.(false);
    if (outcome?.status === "done") onAdded(outcome);
  };
  const submit = (event: FormEvent): void => {
    event.preventDefault();
    if (state.status === "not-installed") { void add({ kind: "add", target: state.target, install: true }); return; }
    const read = readServerTarget(address.destination, address.port);
    if (read.ok) void add({ kind: "add", target: read.target, install: false });
    else fail(read.message);
  };
  return <form className={className} onSubmit={submit}>
    <ServerAddressFields value={address} disabled={working} onChange={(next) => { setAddress(next); if (!working) reset(); }}
      help="This computer needs to reach it with an SSH key. Your devices will be able to run agents there as that user. The server never receives your Nora sign-in." />
    {state.status === "failed" && <p role="alert" className="text-sm text-destructive">{state.message}</p>}
    {state.status === "not-installed" && <div role="status" className="space-y-1 text-sm">
      <p className="font-medium">Install Nora on {state.target.destination}?</p>
      <p className="text-xs text-muted-foreground">It runs in the background as that user, in ~/.nora-server. It needs no administrator access and opens no public port. This can take a few minutes.</p>
    </div>}
    {working ? <ServerSetupProgress step={step} onCancel={cancel} /> : <div className="flex justify-end">
      <Button type="submit" size="sm" disabled={!address.destination.trim()}>{state.status === "not-installed" ? "Install and add" : "Add server"}</Button>
    </div>}
  </form>;
}
