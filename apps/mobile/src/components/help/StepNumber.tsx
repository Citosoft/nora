import { Text, View } from "react-native";
import type { Theme } from "@/types/theme.types";
import { layout, type } from "@/theme/tokens";
import { useThemedStyles } from "@/hooks/useThemedStyles";

export function StepNumber({ value }: { value: number }) {
  const styles = useThemedStyles(createStyles);
  return <View style={styles.circle}><Text style={styles.number}>{value}</Text></View>;
}

const createStyles = (theme: Theme) => ({
  circle: { width: layout.iconTile, height: layout.iconTile, borderRadius: layout.iconTile / 2, backgroundColor: theme.colors.pressed, alignItems: "center" as const, justifyContent: "center" as const },
  number: { ...type.subheadline, fontWeight: "600" as const, color: theme.colors.text }
});
