import { Pressable, ScrollView, Text, View } from "react-native";
import type { Theme } from "@/types/theme.types";
import { monospaceFont, radii, spacing, type } from "@/theme/tokens";
import { useCopy } from "@/hooks/useCopy";
import { useTheme } from "@/hooks/useTheme";
import { useThemedStyles } from "@/hooks/useThemedStyles";
import { Icon } from "@/components/common/Icon";

export function CodeBlock({ text, language }: { text: string; language: string | null }) {
  const styles = useThemedStyles(createStyles);
  const { colors } = useTheme();
  const { copied, copy } = useCopy(text);
  return (
    <View style={styles.block}>
      <View style={styles.header}>
        <Text style={styles.language} numberOfLines={1}>{language ?? "Code"}</Text>
        <Pressable accessibilityRole="button" accessibilityLabel={copied ? "Copied" : "Copy code"} onPress={copy} hitSlop={spacing.sm}
          style={({ pressed }) => [styles.copy, pressed && styles.pressed]}>
          <Icon name={copied ? "checkmark" : "copy-outline"} size={14} color={colors.textMuted} />
          <Text style={styles.copyText}>{copied ? "Copied" : "Copy"}</Text>
        </Pressable>
      </View>
      <ScrollView horizontal style={styles.scroll} contentContainerStyle={styles.content} accessibilityLabel={language ? `${language} code` : "Code"}>
        <Text style={styles.code} selectable>{text}</Text>
      </ScrollView>
    </View>
  );
}

const createStyles = (theme: Theme) => ({
  block: { borderRadius: radii.sm, backgroundColor: theme.colors.codeBackground, overflow: "hidden" as const },
  header: { flexDirection: "row" as const, alignItems: "center" as const, justifyContent: "space-between" as const, gap: spacing.md, paddingHorizontal: spacing.lg, paddingTop: spacing.sm },
  language: { ...type.caption, color: theme.colors.textMuted, flexShrink: 1 },
  copy: { minHeight: 28, flexDirection: "row" as const, alignItems: "center" as const, gap: spacing.xs },
  copyText: { ...type.caption, fontWeight: "500" as const, color: theme.colors.textMuted },
  pressed: { opacity: 0.5 },
  scroll: { flexGrow: 0 },
  content: { paddingHorizontal: spacing.lg, paddingTop: spacing.xs, paddingBottom: spacing.md },
  code: { ...type.code, fontFamily: monospaceFont, color: theme.colors.text }
});
