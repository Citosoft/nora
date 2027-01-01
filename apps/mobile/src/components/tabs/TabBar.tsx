import { Pressable, Text, View } from "react-native";
import type { TabBarProps } from "@/types/tabs.types";
import type { Theme } from "@/types/theme.types";
import { appTabs } from "@/config/appTabs";
import { layout, radii, type } from "@/theme/tokens";
import { useThemedStyles } from "@/hooks/useThemedStyles";
import { useTheme } from "@/hooks/useTheme";
import { useWaitingCount } from "@/hooks/useWaitingCount";
import { useWindowInsets } from "@/hooks/useWindowInsets";
import { Glass } from "@/components/common/Glass";
import { Icon } from "@/components/common/Icon";
import { NoraTabIcon } from "./NoraTabIcon";

/** The web app's floating tab bar, shaped like the one in iOS 26. */
export function TabBar({ routes, selectedKey, onSelect }: TabBarProps) {
  const styles = useThemedStyles(createStyles);
  const { colors } = useTheme();
  const waiting = useWaitingCount();
  const { bottom } = useWindowInsets();
  return (
    <View pointerEvents="box-none" style={[styles.place, { bottom: Math.max(bottom, layout.tabBarMargin) }]}>
      <Glass style={styles.bar} accessibilityRole="tablist">
        {appTabs.map(({ route, label, icon }) => {
          const key = routes.find(({ name }) => name === route)?.key;
          const active = key === selectedKey;
          const badge = route === "(inbox)" && waiting > 0;
          const color = active ? colors.text : colors.textMuted;
          return (
            <Pressable key={route} accessibilityRole="tab" aria-selected={active} accessibilityLabel={badge ? `${label}, ${waiting} waiting for you` : label}
              onPress={() => key && onSelect(key)} style={({ pressed }) => [styles.tab, active && styles.active, pressed && styles.pressed]}>
              {icon === "nora" ? <NoraTabIcon size={22} color={color} selected={active} /> : <Icon name={active ? icon.selected : icon.default} size={22} color={color} />}
              {badge ? <View style={styles.badge}><Text style={styles.badgeText}>{waiting}</Text></View> : null}
            </Pressable>
          );
        })}
      </Glass>
    </View>
  );
}

const createStyles = (theme: Theme) => ({
  place: { position: "absolute" as const, left: 0, right: 0, alignItems: "center" as const, paddingHorizontal: layout.gutter },
  bar: { width: "100%" as const, maxWidth: 440, height: layout.tabBarHeight, flexDirection: "row" as const, padding: 4, borderRadius: radii.pill },
  tab: { flex: 1, minWidth: 0, alignItems: "center" as const, justifyContent: "center" as const, borderRadius: radii.pill },
  active: { backgroundColor: theme.colors.accentFill },
  pressed: { opacity: 0.6 },
  badge: { position: "absolute" as const, top: 4, left: "54%" as const, minWidth: 17, height: 17, borderRadius: 9, paddingHorizontal: 4, alignItems: "center" as const, justifyContent: "center" as const,
    backgroundColor: theme.colors.tones.attention.solid },
  badgeText: { ...type.caption, lineHeight: 13, fontWeight: "600" as const, color: "#000000" }
});
