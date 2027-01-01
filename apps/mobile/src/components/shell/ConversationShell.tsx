import { useEffect } from "react";
import { StyleSheet, View } from "react-native";
import { router } from "expo-router";
import type { ConversationShellProps } from "@/types/sidebar.types";
import { routes } from "@/navigation/routes";
import { useIsWideLayout } from "@/hooks/useIsWideLayout";
import { usePreferences } from "@/hooks/usePreferences";
import { useRuntimeSession } from "@/hooks/useRuntimeSession";
import { useTheme } from "@/hooks/useTheme";
import { ConnectionBanner } from "@/components/runtimes/ConnectionBanner";
import { RuntimeLookupState } from "@/components/runtimes/RuntimeLookupState";
import { SidebarFrame } from "@/components/sidebar/SidebarFrame";
import { ChatTopBar } from "./ChatTopBar";

/** Frame for the new-chat and chat screens: top bar, the sidebar of chats on wide windows, connection notice, then content. */
export function ConversationShell({ runtimeId, activeConversationId, center, inTab = false, children }: ConversationShellProps) {
  const { colors } = useTheme();
  const lookup = useRuntimeSession(runtimeId);
  const wide = useIsWideLayout();
  const ready = lookup.status === "ready";
  const { preferences, update } = usePreferences();
  const isLast = preferences.lastRuntimeId === runtimeId;
  useEffect(() => {
    if (ready && !isLast) void update((current) => ({ ...current, lastRuntimeId: runtimeId }));
  }, [isLast, ready, runtimeId, update]);
  const back = (): void => {
    if (router.canGoBack()) router.back();
    else router.replace(routes.home);
  };
  return (
    <View style={[styles.fill, { backgroundColor: colors.background }]}>
      <SidebarFrame runtimeId={runtimeId} runtimeName={ready ? lookup.name : null} activeConversationId={activeConversationId}>
        <ChatTopBar center={center} onBack={wide || inTab ? undefined : back}
          onNewChat={() => inTab ? router.push(routes.newConversation(runtimeId)) : router.replace(routes.newConversation(runtimeId))} />
        {ready ? (
          <>
            <ConnectionBanner session={lookup.session} snapshot={lookup.snapshot} runtimeName={lookup.name} />
            <View style={styles.fill}>{children}</View>
          </>
        ) : <RuntimeLookupState lookup={lookup} />}
      </SidebarFrame>
    </View>
  );
}

const styles = StyleSheet.create({ fill: { flex: 1 } });
