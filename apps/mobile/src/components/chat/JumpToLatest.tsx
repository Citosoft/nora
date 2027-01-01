import { StyleSheet } from "react-native";
import { spacing } from "@/theme/tokens";
import { useTheme } from "@/hooks/useTheme";
import { GlassButton } from "@/components/common/GlassButton";
import { Icon } from "@/components/common/Icon";

export function JumpToLatest({ visible, above, onPress }: { visible: boolean; /** Height of what floats over the bottom of the messages. */ above: number; onPress: () => void }) {
  const { colors } = useTheme();
  if (!visible) return null;
  return (
    <GlassButton label="Jump to the latest message" onPress={onPress} outerStyle={[styles.place, { bottom: above + spacing.md }]} style={styles.button}>
      <Icon name="arrow-down" size={19} color={colors.text} />
    </GlassButton>
  );
}

const styles = StyleSheet.create({
  place: { position: "absolute", alignSelf: "center" },
  button: { width: 40, height: 40 }
});
