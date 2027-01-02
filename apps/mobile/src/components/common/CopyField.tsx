import { Text, View } from "react-native";
import type { Theme } from "@/types/theme.types";
import { monospaceFont, radii, spacing, type } from "@/theme/tokens";
import { useCopy } from "@/hooks/useCopy";
import { useThemedStyles } from "@/hooks/useThemedStyles";
import { Button } from "./Button";

/** Text to paste somewhere else, such as a command or a code. */
export function CopyField({ label, text }: { label: string; text: string }) {
  const styles = useThemedStyles(createStyles);
  const { copied, copy } = useCopy(text);
  return (
    <View style={styles.box}>
      <Text style={styles.text} selectable accessibilityLabel={`${label}: ${text}`}>{text}</Text>
      <Button label={copied ? "Copied" : "Copy"} icon={copied ? "checkmark" : "copy-outline"} compact accessibilityLabel={`Copy ${label.toLowerCase()}`} onPress={copy} />
    </View>
  );
}

const createStyles = (theme: Theme) => ({
  box: { padding: spacing.lg, gap: spacing.md, borderRadius: radii.md, backgroundColor: theme.colors.fill, alignItems: "flex-start" as const },
  text: { ...type.subheadline, alignSelf: "stretch" as const, fontFamily: monospaceFont, color: theme.colors.text }
});
