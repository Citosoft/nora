import { useLocalSearchParams } from "expo-router";
import { singleParam } from "@/navigation/routeParams";
import { parseBotDirectoryIntent } from "@/state/botSettings";
import { BotsScreen } from "@/components/screens/BotsScreen";

export default function BotsRoute() {
  const params = useLocalSearchParams<{ runtimeId: string; create?: string; workspaceId?: string }>();
  const intent = parseBotDirectoryIntent(singleParam(params.create), singleParam(params.workspaceId));
  return <BotsScreen runtimeId={singleParam(params.runtimeId)} intent={intent} />;
}
