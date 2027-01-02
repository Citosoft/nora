import { ComputerProjects } from "@/components/computer-projects/ComputerProjects";
import { RuntimeScreen } from "@/components/runtimes/RuntimeScreen";
import { routes } from "@/navigation/routes";

export function ComputerProjectsScreen({ runtimeId }: { runtimeId: string }) {
  return <RuntimeScreen runtimeId={runtimeId} narrow title={() => "Projects"} subtitle={(runtime) => runtime.name}
    back={{ fallbackHref: routes.runtimeSettings(runtimeId), label: "Computer settings" }}>
    {(runtime) => <ComputerProjects runtime={runtime} />}
  </RuntimeScreen>;
}
