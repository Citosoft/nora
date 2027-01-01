import { Animated, StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { NavBarProps } from "@/types/navigationUi.types";
import type { Theme } from "@/types/theme.types";
import { layout, spacing, type } from "@/theme/tokens";
import { useThemedStyles } from "@/hooks/useThemedStyles";
import { EdgeFade } from "./EdgeFade";
import { NavButton } from "./NavButton";

/** iOS navigation bar: glass buttons at the edges and a centred inline title. Content scrolling beneath fades out towards the top. */
export function NavBar({ title, subtitle, back, leading, trailing, titleOpacity, fadeOpacity, floating, maxWidth }: NavBarProps) {
  const styles = useThemedStyles(createStyles);
  const insets = useSafeAreaInsets();
  const goBack = (): void => {
    if (!back) return;
    if (router.canGoBack()) router.back();
    else router.replace(back.fallbackHref);
  };
  return (
    <View style={[styles.bar, { paddingTop: insets.top }, floating && styles.floating]}>
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: fadeOpacity }]}><EdgeFade /></Animated.View>
      <View style={[styles.row, { maxWidth }]}>
        <Animated.View pointerEvents="none" style={[styles.titles, { opacity: titleOpacity }]}>
          {title ? <Text style={styles.title} accessibilityRole="header" numberOfLines={1}>{title}</Text> : null}
          {subtitle ? <Text style={styles.subtitle} numberOfLines={1}>{subtitle}</Text> : null}
        </Animated.View>
        <View style={styles.side}>
          {leading ?? (back ? <NavButton icon="chevron-back" label={`Back to ${back.label}`} onPress={goBack} /> : null)}
        </View>
        <View style={[styles.side, styles.trailing]}>{trailing}</View>
      </View>
    </View>
  );
}

const createStyles = (theme: Theme) => ({
  bar: { zIndex: 10 },
  floating: { position: "absolute" as const, top: 0, left: 0, right: 0 },
  row: { height: layout.navBarHeight, flexDirection: "row" as const, alignItems: "center" as const, justifyContent: "space-between" as const,
    paddingHorizontal: layout.gutter, width: "100%" as const, alignSelf: "center" as const },
  side: { flexDirection: "row" as const, alignItems: "center" as const, gap: spacing.sm, minWidth: 38 },
  trailing: { justifyContent: "flex-end" as const },
  titles: { position: "absolute" as const, left: 104, right: 104, top: 0, bottom: 0, alignItems: "center" as const, justifyContent: "center" as const },
  title: { ...type.headline, color: theme.colors.text, textAlign: "center" as const },
  subtitle: { ...type.caption, color: theme.colors.textMuted, textAlign: "center" as const }
});
