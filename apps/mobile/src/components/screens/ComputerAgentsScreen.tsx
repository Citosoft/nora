import { ComputerAgents } from "@/components/computer-agents/ComputerAgents";
import { RuntimeScreen } from "@/components/runtimes/RuntimeScreen";
import { routes } from "@/navigation/routes";

export function ComputerAgentsScreen({ runtimeId }: { runtimeId: string }) {
  return <RuntimeScreen runtimeId={runtimeId} narrow title={() => "Agents"} subtitle={(runtime) => runtime.name}
    back={{ fallbackHref: routes.runtimeSettings(runtimeId), label: "Computer settings" }}>
    {(runtime) => <ComputerAgents runtime={runtime} />}
  </RuntimeScreen>;
}
