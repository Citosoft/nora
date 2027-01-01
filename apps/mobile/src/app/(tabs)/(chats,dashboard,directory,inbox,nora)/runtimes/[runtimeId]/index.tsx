import { useLocalSearchParams } from "expo-router";
import { RuntimeHomeScreen } from "@/components/screens/RuntimeHomeScreen";
import { singleParam } from "@/navigation/routeParams";

export default function RuntimeHomeRoute() {
  const { runtimeId } = useLocalSearchParams<{ runtimeId: string }>();
  return <RuntimeHomeScreen runtimeId={singleParam(runtimeId)} />;
}
