import { useLocalSearchParams } from "expo-router";
import { singleParam } from "@/navigation/routeParams";
import { UsageScreen } from "@/components/screens/UsageScreen";

export default function UsageRoute() {
  const { runtimeId } = useLocalSearchParams<{ runtimeId: string }>();
  return <UsageScreen runtimeId={singleParam(runtimeId)} />;
}
