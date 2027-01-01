import { useState } from "react";
import { Animated, Modal, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { RuntimeDirectoryEntry } from "@shared/types/remote-access/directory.types";
import type { ComputerMenuProps } from "@/types/computerMenu.types";
import type { Theme } from "@/types/theme.types";
import { hairline, layout, radii, spacing, type } from "@/theme/tokens";
import { routes } from "@/navigation/routes";
import { describeReachability } from "@shared/remote-access/client/probeRuntime";
import { useMountedTransition } from "@/hooks/useMountedTransition";
import { useRuntimeDirectory } from "@/hooks/useRuntimeDirectory";
import { useRuntimeReachability } from "@/hooks/useRuntimeReachability";
import { useTheme } from "@/hooks/useTheme";
import { useThemedStyles } from "@/hooks/useThemedStyles";
import { Icon } from "@/components/common/Icon";
import { ListRow } from "@/components/common/ListRow";
import { ComputerSummary } from "@/components/runtimes/ComputerSummary";

/** Drops down from the button it wraps: the workspace a new chat runs in, then every linked computer with its live status. iOS has a system menu instead (`.ios.tsx`). */
export function ComputerMenu({ currentRuntimeId, workspace, onPick, children }: ComputerMenuProps) {
  const [visible, setVisible] = useState(false);
  const onClose = (): void => setVisible(false);
  const button = children(() => setVisible((value) => !value), visible);
  const styles = useThemedStyles(createStyles);
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const directory = useRuntimeDirectory();
  const { height } = useWindowDimensions();
  const { mounted, progress } = useMountedTransition(visible, 220, 160);

  if (!mounted) return button;
  const state = directory.state;
  const runtimes = state.status === "ready" ? state.value.runtimes : [];
  const go = (href: string): void => {
    onClose();
    router.push(href);
  };
  const translateY = progress.interpolate({ inputRange: [0, 1], outputRange: [-16, 0] });
  const scaleY = progress.interpolate({ inputRange: [0, 1], outputRange: [0.92, 1] });
  return (
    <>
    {button}
    <Modal visible transparent animationType="none" onRequestClose={onClose} statusBarTranslucent>
      <Animated.View style={[StyleSheet.absoluteFill, styles.scrim, { opacity: progress }]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityRole="button" accessibilityLabel="Close computer list" />
      </Animated.View>
      <Animated.View accessibilityViewIsModal style={[styles.menu, { top: insets.top + layout.navBarHeight, opacity: progress, transform: [{ translateY }, { scaleY }] }]}>
        <ScrollView style={{ maxHeight: height * 0.7 }} contentContainerStyle={styles.content}>
          {workspace && workspace.workspaces.length > 1 ? (
            <View style={styles.section}>
              <Text style={styles.heading} accessibilityRole="header">Start the chat in</Text>
              {workspace.workspaces.map(({ id, name }) => {
                const selected = id === workspace.selected?.id;
                return (
                  <Pressable key={id} accessibilityRole="button" accessibilityState={{ selected }} onPress={() => { onClose(); workspace.onSelect(id); }}
                    style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
                    <Icon name={selected ? "folder-open-outline" : "folder-outline"} size={22} color={colors.text} />
                    <Text style={styles.name} numberOfLines={1}>{name}</Text>
                    {selected ? <Icon name="checkmark" size={22} color={colors.text} /> : null}
                  </Pressable>
                );
              })}
            </View>
          ) : null}
          <Text style={styles.heading} accessibilityRole="header">Computers</Text>
          {state.status === "loading" ? <Text style={styles.note}>Finding your computers…</Text> : null}
          {state.status === "error" ? <Text style={styles.note}>{state.message}</Text> : null}
          {runtimes.map((runtime) => (
            <ComputerOption key={runtime.installationId} runtime={runtime} current={runtime.installationId === currentRuntimeId}
              onPick={() => { onClose(); if (runtime.installationId !== currentRuntimeId) onPick(runtime.installationId); }} />
          ))}
          <View style={styles.actions}>
            <ListRow title="Dashboard" leading={<Icon name="grid-outline" size={22} color={colors.text} />} onPress={() => go(routes.dashboard)} />
            <ListRow title="Usage" leading={<Icon name="speedometer-outline" size={22} color={colors.text} />} onPress={() => go(routes.usage(currentRuntimeId))} />
            <ListRow title="Computer settings" leading={<Icon name="settings-outline" size={22} color={colors.text} />} onPress={() => go(routes.runtimeSettings(currentRuntimeId))} />
            <ListRow title="Manage computers" leading={<Icon name="desktop-outline" size={22} color={colors.text} />} onPress={() => go(routes.computers)} />
            <ListRow title="App settings" leading={<Icon name="options-outline" size={22} color={colors.text} />} onPress={() => go(routes.settings)} />
          </View>
        </ScrollView>
      </Animated.View>
    </Modal>
    </>
  );
}

function ComputerOption({ runtime, current, onPick }: { runtime: RuntimeDirectoryEntry; current: boolean; onPick: () => void }) {
  const styles = useThemedStyles(createStyles);
  const { colors } = useTheme();
  const { reachability } = useRuntimeReachability(runtime);
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected: current }} accessibilityLabel={`${runtime.name}, ${describeReachability(reachability)}`}
      onPress={onPick} style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
      <ComputerSummary runtime={runtime} reachability={reachability} />
      {current ? <Icon name="checkmark" size={22} color={colors.text} /> : null}
    </Pressable>
  );
}

const createStyles = (theme: Theme) => ({
  scrim: { backgroundColor: theme.colors.overlay },
  menu: { position: "absolute" as const, alignSelf: "center" as const, width: "92%" as const, maxWidth: 360, borderRadius: radii.xl,
    backgroundColor: theme.colors.elevated, overflow: "hidden" as const, transformOrigin: "top", boxShadow: `0px 12px 40px ${theme.colors.shadow}`,
    borderWidth: theme.scheme === "dark" ? hairline : 0, borderColor: theme.colors.separator },
  content: { paddingVertical: spacing.md },
  heading: { ...type.subheadline, color: theme.colors.textMuted, paddingHorizontal: layout.gutter, paddingVertical: spacing.xs },
  section: { borderBottomWidth: hairline, borderBottomColor: theme.colors.separator, marginBottom: spacing.md, paddingBottom: spacing.sm },
  name: { ...type.body, flex: 1, color: theme.colors.text },
  note: { ...type.subheadline, color: theme.colors.textMuted, paddingHorizontal: layout.gutter, paddingVertical: spacing.sm },
  row: { minHeight: layout.rowHeight, flexDirection: "row" as const, alignItems: "center" as const, gap: spacing.md, paddingHorizontal: layout.gutter, paddingVertical: spacing.sm },
  actions: { borderTopWidth: hairline, borderTopColor: theme.colors.separator, marginTop: spacing.sm, paddingTop: spacing.sm },
  pressed: { backgroundColor: theme.colors.pressed }
});
