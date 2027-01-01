import { useSyncExternalStore } from "react";
import { Pressable, Text } from "react-native";
import type { DemoConnection } from "@/types/demo.types";
import type { Theme } from "@/types/theme.types";
import { layout, spacing, type } from "@/theme/tokens";
import { demoConnectionOptions } from "@/demo/connection";
import { useTheme } from "@/hooks/useTheme";
import { useThemedStyles } from "@/hooks/useThemedStyles";
import { Icon } from "@/components/common/Icon";
import { OptionsMenu } from "@/components/common/OptionsMenu";
import { StatusDot } from "@/components/common/StatusDot";

/** Shows the demo computer's connection and lets the user break it, to see how the app behaves when a real one drops. */
export function DemoConnectionPicker({ connection }: { connection: DemoConnection }) {
  const styles = useThemedStyles(createStyles);
  const { colors } = useTheme();
  const current = useSyncExternalStore(connection.subscribe, connection.current, connection.current);
  const selected = demoConnectionOptions.find(({ id }) => id === current);
  if (!selected) return null;
  const label = `Demo mode, ${selected.label}`;
  return (
    <OptionsMenu label={label} style={styles.menu} title="Simulate a connection problem" message="See how the app behaves when your computer drops off."
      options={demoConnectionOptions.map(({ id, label: text, icon }) => ({ label: text, icon, selected: id === current, onPress: () => connection.set(id) }))}>
      {(open) => <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityHint="Simulates connection problems" onPress={open}
        style={({ pressed }) => [styles.trigger, pressed && styles.pressed]}>
        <StatusDot tone={selected.tone} size={7} />
        <Text style={styles.label} numberOfLines={1}>Demo · {selected.label}</Text>
        <Icon name="chevron-down" size={13} color={colors.textMuted} />
      </Pressable>}
    </OptionsMenu>
  );
}

const createStyles = (theme: Theme) => ({
  menu: { flex: 1 },
  trigger: { flex: 1, minWidth: 0, minHeight: layout.minTouchTarget - spacing.sm, flexDirection: "row" as const, alignItems: "center" as const, gap: spacing.sm },
  pressed: { opacity: 0.6 },
  label: { ...type.footnote, color: theme.colors.textMuted, flexShrink: 1 }
});
