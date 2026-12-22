import { Pressable, Text, View } from "react-native";
import Svg, { Defs, LinearGradient, Rect, Stop } from "react-native-svg";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { BotDirectoryBarProps } from "@/types/bot.types";
import type { Theme } from "@/types/theme.types";
import { hairline, layout, radii, spacing, type } from "@/theme/tokens";
import { glassStyle } from "@/platform/glassStyle";
import { useTheme } from "@/hooks/useTheme";
import { useThemedStyles } from "@/hooks/useThemedStyles";
import { Icon } from "@/components/common/Icon";
import { SearchField } from "@/components/common/SearchField";

/** Floats over the end of the bot list: the way to the dashboard, search, and a jump to unread chats further down. */
export function BotDirectoryBar({ search, onSearch, unreadBelow, onShowUnread, onOpenDashboard }: BotDirectoryBarProps) {
  const styles = useThemedStyles(createStyles);
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View pointerEvents="box-none" style={styles.dock}>
      {unreadBelow ? (
        <Pressable accessibilityRole="button" accessibilityLabel={`${unreadBelow} unread further down`} onPress={onShowUnread}
          style={({ pressed }) => [styles.unread, pressed && styles.pressed]}>
          <Text style={styles.unreadText}>{unreadBelow} unread</Text>
          <Icon name="chevron-down" size={15} color="#FFFFFF" />
        </Pressable>
      ) : null}
      <View pointerEvents="box-none" style={[styles.bar, { paddingBottom: Math.max(insets.bottom, spacing.lg) }]}>
        <View pointerEvents="none" style={styles.fade}>
          <Svg width="100%" height="100%" preserveAspectRatio="none">
            <Defs>
              <LinearGradient id="bot-list-fade" x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0" stopColor={colors.background} stopOpacity={0} />
                <Stop offset="0.6" stopColor={colors.background} stopOpacity={0.92} />
                <Stop offset="1" stopColor={colors.background} stopOpacity={1} />
              </LinearGradient>
            </Defs>
            <Rect width="100%" height="100%" fill="url(#bot-list-fade)" />
          </Svg>
        </View>
        {onOpenDashboard ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Dashboard" onPress={onOpenDashboard} style={({ pressed }) => [styles.round, glassStyle, pressed && styles.pressed]}>
            <Icon name="grid-outline" size={20} color={colors.text} />
          </Pressable>
        ) : null}
        <View style={[styles.search, glassStyle]}><SearchField value={search} onChange={onSearch} placeholder="Search" floating /></View>
      </View>
    </View>
  );
}

const createStyles = (theme: Theme) => ({
  dock: { position: "absolute" as const, left: 0, right: 0, bottom: 0, alignItems: "center" as const },
  bar: { width: "100%" as const, flexDirection: "row" as const, gap: spacing.md, paddingHorizontal: layout.gutter + spacing.xs, paddingTop: spacing.xl },
  fade: { position: "absolute" as const, top: 0, right: 0, bottom: 0, left: 0 },
  round: { width: 48, height: 48, borderRadius: 24, alignItems: "center" as const, justifyContent: "center" as const, backgroundColor: theme.colors.composer,
    borderWidth: hairline, borderColor: theme.colors.separator },
  search: { flex: 1, borderRadius: radii.pill, backgroundColor: theme.colors.composer, borderWidth: hairline, borderColor: theme.colors.separator },
  pressed: { opacity: 0.6 },
  unread: { minHeight: 34, flexDirection: "row" as const, alignItems: "center" as const, gap: spacing.xs + 2, paddingHorizontal: spacing.lg, marginBottom: -spacing.sm, zIndex: 1,
    borderRadius: radii.pill, backgroundColor: "#1668D6" },
  unreadText: { ...type.subheadline, color: "#FFFFFF" }
});
