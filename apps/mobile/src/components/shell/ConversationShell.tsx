import { useEffect, useMemo, useState } from "react";
import { PanResponder, StyleSheet, View } from "react-native";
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
import { Sidebar } from "@/components/sidebar/Sidebar";
import { ChatTopBar } from "./ChatTopBar";

/** How close to the left edge a swipe must start to open the sidebar, so it can't fight with code blocks that scroll sideways. */
const edgeWidth = 48;

/** Frame for the new-chat and chat screens: top bar, the sidebar of chats (a drawer, or a permanent column on wide windows), connection notice, then content. */
export function ConversationShell({ runtimeId, activeConversationId, center, children }: ConversationShellProps) {
  const { colors } = useTheme();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const lookup = useRuntimeSession(runtimeId);
  const wide = useIsWideLayout();
  const ready = lookup.status === "ready";
  const { preferences, update } = usePreferences();
  const isLast = preferences.lastRuntimeId === runtimeId;
  useEffect(() => {
    if (ready && !isLast) void update((current) => ({ ...current, lastRuntimeId: runtimeId }));
  }, [isLast, ready, runtimeId, update]);
  const canSwipe = ready && !wide;
  // Where the swipe began is worked out from its movement: `x0` stays 0 until the gesture is claimed.
  const edgeSwipe = useMemo(() => PanResponder.create({
    onMoveShouldSetPanResponderCapture: (_event, { moveX, dx, dy }) => canSwipe && moveX - dx < edgeWidth && dx > 12 && dx > Math.abs(dy) * 2,
    onPanResponderGrant: () => setSidebarOpen(true)
  }), [canSwipe]);
  return (
    <View {...edgeSwipe.panHandlers} style={[styles.fill, { backgroundColor: colors.background }]}>
      <SidebarFrame runtimeId={runtimeId} runtimeName={ready ? lookup.name : null} activeConversationId={activeConversationId}>
        <ChatTopBar center={center} wide={wide} sidebarDisabled={!ready} onOpenSidebar={() => setSidebarOpen(true)}
          onNewChat={() => router.replace(routes.newConversation(runtimeId))} />
        {ready ? (
          <>
            <ConnectionBanner session={lookup.session} snapshot={lookup.snapshot} runtimeName={lookup.name} />
            <View style={styles.fill}>{children}</View>
            {wide ? null : (
              <Sidebar runtimeId={runtimeId} runtimeName={lookup.name} activeConversationId={activeConversationId} visible={sidebarOpen}
                onClose={() => setSidebarOpen(false)} />
            )}
          </>
        ) : <RuntimeLookupState lookup={lookup} />}
      </SidebarFrame>
    </View>
  );
}

const styles = StyleSheet.create({ fill: { flex: 1 } });
