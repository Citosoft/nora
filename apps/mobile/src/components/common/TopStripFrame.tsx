import type { ReactNode } from "react";
import { View } from "react-native";
import { SafeAreaInsetsContext, useSafeAreaInsets } from "react-native-safe-area-context";
import type { Theme } from "@/types/theme.types";
import { layout } from "@/theme/tokens";
import { useThemedStyles } from "@/hooks/useThemedStyles";

/**
 * A slim strip above every screen. The strip covers the status bar area, so the screens below lose their top inset.
 * Passing null removes the strip without remounting the screens.
 */
export function TopStripFrame({ strip, children }: { strip: ReactNode | null; children: ReactNode }) {
  const styles = useThemedStyles(createStyles);
  const insets = useSafeAreaInsets();
  return (
    <View style={styles.fill}>
      {strip ? <View style={[styles.strip, { paddingTop: insets.top }]} accessibilityRole="summary">{strip}</View> : null}
      <SafeAreaInsetsContext.Provider value={strip ? { ...insets, top: 0 } : insets}>{children}</SafeAreaInsetsContext.Provider>
    </View>
  );
}

const createStyles = (theme: Theme) => ({
  fill: { flex: 1 },
  strip: { backgroundColor: theme.colors.fill, paddingHorizontal: layout.gutter }
});
