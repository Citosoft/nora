import { useMemo, useRef } from "react";
import { Animated, Platform, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { ScreenProps } from "@/types/navigationUi.types";
import type { Theme } from "@/types/theme.types";
import { layout, spacing, type } from "@/theme/tokens";
import { useTheme } from "@/hooks/useTheme";
import { useContentWidth } from "@/hooks/useContentWidth";
import { useThemedStyles } from "@/hooks/useThemedStyles";
import { NavBar } from "./NavBar";

const largeTitleCollapse = { inputRange: [28, 48], outputRange: [0, 1], extrapolate: "clamp" as const };
const fadeIn = { inputRange: [0, 12], outputRange: [0, 1], extrapolate: "clamp" as const };

/**
 * Page frame modelled on a UIKit navigation stack: a floating bar over scrolling content, and an optional large title
 * that collapses into the bar.
 */
export function Screen({ title, largeTitle = false, narrow = false, subtitle, back, leading, trailing, scroll = true, refreshControl, children }: ScreenProps) {
  const styles = useThemedStyles(createStyles);
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const maxWidth = useContentWidth(narrow);
  const scrollY = useRef(new Animated.Value(0)).current;
  const collapsingHeader = largeTitle && scroll;
  const titleOpacity = useMemo(() => (collapsingHeader ? scrollY.interpolate(largeTitleCollapse) : 1), [collapsingHeader, scrollY]);
  const fadeOpacity = useMemo(() => (scroll ? scrollY.interpolate(fadeIn) : 0), [scroll, scrollY]);
  const onScroll = useMemo(() => Animated.event([{ nativeEvent: { contentOffset: { y: scrollY } } }], { useNativeDriver: Platform.OS !== "web" }), [scrollY]);
  const { background } = colors;
  const barHeight = insets.top + layout.navBarHeight;

  const bar = <NavBar title={title} subtitle={collapsingHeader ? undefined : subtitle} back={back} leading={leading} trailing={trailing}
    titleOpacity={titleOpacity} fadeOpacity={fadeOpacity} floating={scroll} maxWidth={maxWidth} />;

  if (!scroll) {
    return (
      <View style={[styles.fill, { backgroundColor: background }]}>
        {bar}
        <View style={[styles.fill, styles.column, { maxWidth }]}>{children}</View>
      </View>
    );
  }
  return (
    <View style={[styles.fill, { backgroundColor: background }]}>
      <Animated.ScrollView onScroll={onScroll} scrollEventThrottle={16} keyboardShouldPersistTaps="handled" refreshControl={refreshControl}
        contentContainerStyle={{ paddingTop: barHeight, paddingBottom: insets.bottom + spacing.xxl }}
        scrollIndicatorInsets={{ top: barHeight }}>
        <View style={[styles.column, { maxWidth }]}>
          {largeTitle ? (
            <View style={styles.largeTitleBlock}>
              <Text style={styles.largeTitle} accessibilityRole="header" numberOfLines={2}>{title}</Text>
              {subtitle ? <Text style={styles.largeSubtitle} numberOfLines={1}>{subtitle}</Text> : null}
            </View>
          ) : <View style={styles.topGap} />}
          <View style={styles.content}>{children}</View>
        </View>
      </Animated.ScrollView>
      {bar}
    </View>
  );
}

const createStyles = (theme: Theme) => ({
  fill: { flex: 1 },
  column: { width: "100%" as const, alignSelf: "center" as const },
  largeTitleBlock: { paddingHorizontal: layout.gutter + spacing.xs, paddingTop: spacing.xs, paddingBottom: spacing.xl },
  largeTitle: { ...type.largeTitle, color: theme.colors.text },
  largeSubtitle: { ...type.subheadline, color: theme.colors.textMuted, marginTop: spacing.xxs },
  topGap: { height: spacing.sm },
  content: { gap: spacing.xl }
});
