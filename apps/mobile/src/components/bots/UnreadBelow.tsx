import { StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { spacing, type } from "@/theme/tokens";
import { GlassButton } from "@/components/common/GlassButton";
import { Icon } from "@/components/common/Icon";

/** Floats over the end of the bot list: a jump to unread chats further down. */
export function UnreadBelow({ count, onPress }: { count: number; onPress: () => void }) {
  const insets = useSafeAreaInsets();
  if (!count) return null;
  return (
    <View pointerEvents="box-none" style={[styles.place, { bottom: insets.bottom + spacing.md }]}>
      <GlassButton label={`${count} unread further down`} onPress={onPress} tint="#1668D6" style={styles.button}>
        <Text style={styles.text}>{count} unread</Text>
        <Icon name="chevron-down" size={15} color="#FFFFFF" />
      </GlassButton>
    </View>
  );
}

const styles = StyleSheet.create({
  place: { position: "absolute", left: 0, right: 0, alignItems: "center" },
  button: { minHeight: 36, paddingHorizontal: spacing.lg },
  text: { ...type.subheadline, color: "#FFFFFF" }
});
