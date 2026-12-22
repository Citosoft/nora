import type { BotRouteProps } from "@/types/bot.types";
import { routes } from "@/navigation/routes";
import { RuntimeScreen } from "@/components/runtimes/RuntimeScreen";
import { BotProfile } from "@/components/bots/BotProfile";

export function BotProfileScreen({ runtimeId, botId, workspaceId }: BotRouteProps) {
  return <RuntimeScreen runtimeId={runtimeId} narrow title={() => ""} back={{ label: "Bots", fallbackHref: routes.bots(runtimeId) }}>
    {(runtime) => <BotProfile runtime={runtime} runtimeId={runtimeId} botId={botId} workspaceId={workspaceId} />}
  </RuntimeScreen>;
}
