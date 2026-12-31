import { useState } from "react";
import { Pressable } from "react-native";
import { router } from "expo-router";
import type { BotDirectoryIntent, BotsScreenProps } from "@/types/botSettings.types";
import { routes } from "@/navigation/routes";
import { capabilityGate } from "@shared/remote-access/client/runtimeCompatibility";
import { useAppAccount } from "@/hooks/useAppAccount";
import { useIsWideLayout } from "@/hooks/useIsWideLayout";
import { AccountAvatar } from "@/components/common/AccountAvatar";
import { NavButton } from "@/components/common/NavButton";
import { RuntimeScreen } from "@/components/runtimes/RuntimeScreen";
import { BotDirectory } from "@/components/bots/BotDirectory";

/** The bot list with nothing around it but your account and a way to add a bot. */
export function BotsScreen({ runtimeId, intent }: BotsScreenProps) {
  const [current, setCurrent] = useState<BotDirectoryIntent>(intent);
  const { user } = useAppAccount();
  const wide = useIsWideLayout();
  const change = (next: BotDirectoryIntent): void => {
    // Opened just to create a bot (from the sidebar or the dashboard): closing goes back there rather than to this list.
    if (next.kind === "list" && intent.kind !== "list" && router.canGoBack()) router.back();
    else setCurrent(next);
  };
  // On wide windows the sidebar beside the list already has the account.
  const account = wide ? undefined : (
    <Pressable accessibilityRole="button" accessibilityLabel="Settings" hitSlop={6} onPress={() => router.push(routes.settings)} style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}>
      <AccountAvatar imageUrl={user?.imageUrl ?? null} name={user?.fullName || user?.email || "Your account"} size={36} quiet />
    </Pressable>
  );
  return (
    <RuntimeScreen runtimeId={runtimeId} title={() => ""} scroll={false} leading={account}
      trailing={({ snapshot }) => snapshot.info.status === "ready" && capabilityGate(snapshot.info.value, "bots.manage").enabled
        ? <NavButton icon="add" label="New bot" onPress={() => change({ kind: "create", workspaceId: null })} /> : null}>
      {(runtime) => <BotDirectory runtime={runtime} runtimeId={runtimeId} intent={current} onIntent={change} />}
    </RuntimeScreen>
  );
}
