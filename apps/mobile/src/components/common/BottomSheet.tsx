import { Animated, Modal, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { BottomSheetProps } from "@/types/navigationUi.types";
import type { Theme } from "@/types/theme.types";
import { layout, radii, spacing, type } from "@/theme/tokens";
import { useMountedTransition } from "@/hooks/useMountedTransition";
import { useTheme } from "@/hooks/useTheme";
import { useThemedStyles } from "@/hooks/useThemedStyles";
import { BarIconButton } from "./BarIconButton";
import { Icon } from "./Icon";

/** A titled sheet for settings with several groups; plain one-tap choices use `ActionSheet`. */
export function BottomSheet({ visible, title, onClose, children }: BottomSheetProps) {
  const styles = useThemedStyles(createStyles);
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const { mounted, progress } = useMountedTransition(visible, 260, 200);
  if (!mounted) return null;
  const translateY = progress.interpolate({ inputRange: [0, 1], outputRange: [height * 0.6, 0] });
  return (
    <Modal visible transparent animationType="none" onRequestClose={onClose} statusBarTranslucent>
      <Animated.View style={[StyleSheet.absoluteFill, styles.scrim, { opacity: progress }]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityRole="button" accessibilityLabel={`Close ${title}`} />
      </Animated.View>
      <Animated.View accessibilityViewIsModal style={[styles.sheet, { maxHeight: height * 0.82, transform: [{ translateY }], opacity: progress }]}>
        <View style={styles.header}>
          <Text style={styles.title} accessibilityRole="header">{title}</Text>
          <BarIconButton label="Done" onPress={onClose}><Icon name="close" size={24} color={colors.textMuted} /></BarIconButton>
        </View>
        <ScrollView contentContainerStyle={[styles.content, { paddingBottom: Math.max(insets.bottom, spacing.lg) }]} keyboardShouldPersistTaps="handled">
          {children}
        </ScrollView>
      </Animated.View>
    </Modal>
  );
}

const createStyles = (theme: Theme) => ({
  scrim: { backgroundColor: theme.colors.overlay },
  sheet: { position: "absolute" as const, bottom: 0, alignSelf: "center" as const, width: "100%" as const, maxWidth: 560,
    borderTopLeftRadius: radii.xl, borderTopRightRadius: radii.xl, backgroundColor: theme.scheme === "dark" ? theme.colors.surface : theme.colors.background },
  header: { flexDirection: "row" as const, alignItems: "center" as const, paddingLeft: layout.gutter + spacing.xs, paddingRight: spacing.sm, paddingTop: spacing.sm },
  title: { ...type.headline, flex: 1, color: theme.colors.text },
  content: { paddingHorizontal: layout.gutter, gap: spacing.xl, paddingTop: spacing.sm }
});
