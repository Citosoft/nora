import { presentOtherComputer } from "@/components/app/logic/remote-runtimes/hosts";
import { ComputerIcon } from "./ComputerIcon";
import type { RemoteHostViewProps } from "@/components/app/types/remoteRuntimes.types";

/** One of the account's other computers: its name, whether it is connected, and what is wrong if it is not. */
export function ComputerSummary({ host }: RemoteHostViewProps) {
  const { name, environment, connection } = host.runtime;
  const { status, detail } = presentOtherComputer(host);
  return <>
    <div className="flex items-center gap-2 text-sm">
      <ComputerIcon environment={environment} className="size-4 shrink-0 text-muted-foreground" />
      <span className="min-w-0 flex-1 truncate font-medium">{name}</span>
      <span role="status" className="flex shrink-0 items-center gap-1.5 text-xs text-muted-foreground">
        {connection.status === "online" && <span className="size-1.5 rounded-full bg-emerald-500" aria-hidden="true" />}{status}</span>
    </div>
    {detail && <p className="mt-1 pl-6 text-xs text-muted-foreground">{detail}</p>}
  </>;
}
