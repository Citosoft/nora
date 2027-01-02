import { useLocalSearchParams } from "expo-router";
import { singleParam } from "@/navigation/routeParams";
import { ComputerAgentsScreen } from "@/components/screens/ComputerAgentsScreen";

export default function AgentsRoute() {
  const { runtimeId } = useLocalSearchParams<{ runtimeId: string }>();
  return <ComputerAgentsScreen runtimeId={singleParam(runtimeId)} />;
}
