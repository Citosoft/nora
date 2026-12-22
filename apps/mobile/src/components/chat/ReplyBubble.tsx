import type { ReactNode } from "react";
import { View } from "react-native";
import type { Theme } from "@/types/theme.types";
import { radii, spacing } from "@/theme/tokens";
import { useThemedStyles } from "@/hooks/useThemedStyles";

/** A bot's side of a direct chat: a left-aligned bubble that stops short of the right edge. */
export function ReplyBubble({ children }: { children: ReactNode }) {
  const styles = useThemedStyles(createStyles);
  return <View style={styles.bubble}>{children}</View>;
}

const createStyles = (theme: Theme) => ({
  bubble: { alignSelf: "flex-start" as const, maxWidth: "90%" as const, backgroundColor: theme.colors.userBubble, borderRadius: radii.lg + 2,
    paddingHorizontal: spacing.md + 2, paddingVertical: spacing.sm + 2 }
});
