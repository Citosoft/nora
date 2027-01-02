import { useLocalSearchParams } from "expo-router";
import { singleParam } from "@/navigation/routeParams";
import { ComputerProjectsScreen } from "@/components/screens/ComputerProjectsScreen";

export default function ProjectsRoute() {
  const { runtimeId } = useLocalSearchParams<{ runtimeId: string }>();
  return <ComputerProjectsScreen runtimeId={singleParam(runtimeId)} />;
}
