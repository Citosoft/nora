import { useRemoteHost } from "@/components/app/hooks/useRemoteHost";
import { connectionProblem } from "@/components/app/logic/remote-runtimes/hosts";
import { ComputerIcon } from "@/components/app/shared/ComputerIcon";

/** The computer a thread runs on, and what is wrong with the connection to it, if anything. */
export function ThreadComputer() {
  const host = useRemoteHost();
  const name = host?.name ?? "This computer";
  const problem = host && connectionProblem(host.connection);
  return <p className="flex min-w-0 items-center gap-1.5 text-muted-foreground" title={`Running on ${host ? name : "this computer"}`}>
    <ComputerIcon environment={host?.environment ?? "desktop"} className="size-3 shrink-0" />
    <span className="sr-only">Running on </span><span className="truncate">{name}</span>
    {problem && <span className="shrink-0">· {problem}</span>}
  </p>;
}
