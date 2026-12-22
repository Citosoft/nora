import { Text } from "react-native";
import type { Theme } from "@/types/theme.types";
import { type } from "@/theme/tokens";
import { chatTime } from "@/state/relativeTime";
import { useThemedStyles } from "@/hooks/useThemedStyles";

export function TimeDivider({ at }: { at: string }) {
  const styles = useThemedStyles(createStyles);
  return <Text style={styles.text}>{chatTime(at, new Date())}</Text>;
}

const createStyles = (theme: Theme) => ({ text: { ...type.caption, color: theme.colors.textMuted, textAlign: "center" as const } });
