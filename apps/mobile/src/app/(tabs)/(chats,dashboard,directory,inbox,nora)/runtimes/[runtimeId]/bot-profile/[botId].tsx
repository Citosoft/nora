import { useLocalSearchParams } from "expo-router";
import { BotProfileScreen } from "@/components/screens/BotProfileScreen";
import { singleParam } from "@/navigation/routeParams";

export default function BotProfileRoute() {
  const { runtimeId, botId, workspaceId } = useLocalSearchParams<{ runtimeId: string; botId: string; workspaceId?: string }>();
  return <BotProfileScreen runtimeId={singleParam(runtimeId)} botId={singleParam(botId)} workspaceId={singleParam(workspaceId) || null} />;
}
