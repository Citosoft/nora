import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { layout, spacing } from "@/theme/tokens";
import { useTheme } from "@/hooks/useTheme";
import { BarIconButton } from "@/components/common/BarIconButton";
import { EdgeFade } from "@/components/common/EdgeFade";
import { Icon } from "@/components/common/Icon";

interface ChatTopBarProps {
  center: ReactNode;
  onNewChat: () => void;
  /** Absent beside the permanent sidebar, where there is nothing to go back to and the bar spans the full width. */
  onBack?: (() => void) | undefined;
}

/** A chat's top bar: glass controls to go back, for what is open and for a new chat. Messages scroll up behind it (`useChatBarOverlap`). */
export function ChatTopBar({ center, onNewChat, onBack }: ChatTopBarProps) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.bar, { paddingTop: insets.top }]}>
      <EdgeFade />
      <View style={[styles.row, onBack && styles.narrow]}>
        {onBack ? <BarIconButton label="Back" onPress={onBack}><Icon name="chevron-back" size={23} color={colors.text} /></BarIconButton> : null}
        <View style={styles.center}>{center}</View>
        <BarIconButton label="New chat" onPress={onNewChat}><Icon name="create-outline" size={23} color={colors.text} /></BarIconButton>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { zIndex: 1 },
  row: { height: layout.chatBarHeight, flexDirection: "row", alignItems: "center", gap: spacing.sm,
    paddingHorizontal: layout.gutter, width: "100%", alignSelf: "center" },
  narrow: { maxWidth: layout.maxContentWidth },
  center: { flex: 1, minWidth: 0, alignItems: "center" }
});
