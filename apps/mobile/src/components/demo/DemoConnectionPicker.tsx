import { useState, useSyncExternalStore } from "react";
import { Pressable, Text } from "react-native";
import type { DemoConnection } from "@/types/demo.types";
import type { Theme } from "@/types/theme.types";
import { layout, spacing, type } from "@/theme/tokens";
import { demoConnectionOptions } from "@/demo/connection";
import { useTheme } from "@/hooks/useTheme";
import { useThemedStyles } from "@/hooks/useThemedStyles";
import { ActionSheet } from "@/components/common/ActionSheet";
import { Icon } from "@/components/common/Icon";
import { StatusDot } from "@/components/common/StatusDot";

/** Shows the demo computer's connection and lets the user break it, to see how the app behaves when a real one drops. */
export function DemoConnectionPicker({ connection }: { connection: DemoConnection }) {
  const styles = useThemedStyles(createStyles);
  const { colors } = useTheme();
  const [open, setOpen] = useState(false);
  const current = useSyncExternalStore(connection.subscribe, connection.current, connection.current);
  const selected = demoConnectionOptions.find(({ id }) => id === current);
  if (!selected) return null;
  return (
    <>
      <Pressable accessibilityRole="button" accessibilityLabel={`Demo mode, ${selected.label}`} accessibilityHint="Simulates connection problems" onPress={() => setOpen(true)}
        style={({ pressed }) => [styles.trigger, pressed && styles.pressed]}>
        <StatusDot tone={selected.tone} size={7} />
        <Text style={styles.label} numberOfLines={1}>Demo · {selected.label}</Text>
        <Icon name="chevron-down" size={13} color={colors.textMuted} />
      </Pressable>
      <ActionSheet visible={open} title="Simulate a connection problem" message="See how the app behaves when your computer drops off." onClose={() => setOpen(false)}
        options={demoConnectionOptions.map(({ id, label, icon }) => ({ label, icon, selected: id === current, onPress: () => connection.set(id) }))} />
    </>
  );
}

const createStyles = (theme: Theme) => ({
  trigger: { flex: 1, minWidth: 0, minHeight: layout.minTouchTarget - spacing.sm, flexDirection: "row" as const, alignItems: "center" as const, gap: spacing.sm },
  pressed: { opacity: 0.6 },
  label: { ...type.footnote, color: theme.colors.textMuted, flexShrink: 1 }
});
