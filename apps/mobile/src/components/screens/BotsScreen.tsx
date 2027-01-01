import { useState } from "react";
import { router } from "expo-router";
import type { BotDirectoryIntent, BotsScreenProps } from "@/types/botSettings.types";
import { routes } from "@/navigation/routes";
import { capabilityGate } from "@shared/remote-access/client/runtimeCompatibility";
import { useIsWideLayout } from "@/hooks/useIsWideLayout";
import { NavButton } from "@/components/common/NavButton";
import { RuntimeScreen } from "@/components/runtimes/RuntimeScreen";
import { BotDirectory } from "@/components/bots/BotDirectory";

/** The bot list with nothing around it but a way to add a bot. */
export function BotsScreen({ runtimeId, intent, inTab = false }: BotsScreenProps) {
  const [current, setCurrent] = useState<BotDirectoryIntent>(intent);
  const wide = useIsWideLayout();
  const change = (next: BotDirectoryIntent): void => {
    // Opened just to create a bot (from the sidebar or the dashboard): closing goes back there rather than to this list.
    if (next.kind === "list" && intent.kind !== "list" && router.canGoBack()) router.back();
    else setCurrent(next);
  };
  return (
    <RuntimeScreen runtimeId={runtimeId} title={() => "Bots"} scroll={false} back={inTab || wide ? undefined : { label: "Chat", fallbackHref: routes.home }}
      trailing={({ snapshot }) => snapshot.info.status === "ready" && capabilityGate(snapshot.info.value, "bots.manage").enabled
        ? <NavButton icon="add" label="New bot" onPress={() => change({ kind: "create", workspaceId: null })} /> : null}>
      {(runtime) => <BotDirectory runtime={runtime} runtimeId={runtimeId} intent={current} onIntent={change} />}
    </RuntimeScreen>
  );
}
