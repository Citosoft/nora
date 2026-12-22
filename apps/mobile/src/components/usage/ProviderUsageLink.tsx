import { router } from "expo-router";
import { Pressable, Text, View } from "react-native";
import type { ProviderUsageLinkProps } from "@/types/providerUsage.types";
import type { Theme } from "@/types/theme.types";
import { radii, spacing, type } from "@/theme/tokens";
import { routes } from "@/navigation/routes";
import { summarizeUsage } from "@/state/providerUsage";
import { useProviderUsage } from "@/hooks/useProviderUsage";
import { useTheme } from "@/hooks/useTheme";
import { useThemedStyles } from "@/hooks/useThemedStyles";
import { Icon } from "@/components/common/Icon";

/** The chosen provider's limits at a glance, leading to the full screen. Shows nothing for providers that report no usage. */
export function ProviderUsageLink({ source, kind, onOpen }: ProviderUsageLinkProps) {
  const styles = useThemedStyles(createStyles);
  const { colors } = useTheme();
  const { state } = useProviderUsage(source.session);
  const value = state.status === "ready" ? state.value : state.status === "error" ? state.stale : null;
  const usage = value?.providers.find((provider) => provider.kind === kind);
  if (value && !usage) return null;
  const summary = usage ? summarizeUsage(usage) : state.status === "error" ? "Couldn't load usage" : "Checking usage…";
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`Usage, ${summary}`} accessibilityHint="Shows limits and reset times"
      onPress={() => { onOpen(); router.push(routes.usage(source.runtimeId)); }} style={({ pressed }) => [styles.link, pressed && styles.pressed]}>
      <Icon name="speedometer-outline" size={20} color={colors.textMuted} />
      <View style={styles.texts}>
        <Text style={styles.title}>Usage</Text>
        <Text style={styles.summary} numberOfLines={2}>{summary}</Text>
      </View>
      <Icon name="chevron-forward" size={17} color={colors.textTertiary} />
    </Pressable>
  );
}

const createStyles = (theme: Theme) => ({
  link: { minHeight: 56, flexDirection: "row" as const, alignItems: "center" as const, gap: spacing.md, paddingHorizontal: spacing.lg, paddingVertical: spacing.md,
    borderRadius: radii.md, backgroundColor: theme.colors.fill },
  pressed: { opacity: 0.6 },
  texts: { flex: 1, minWidth: 0 },
  title: { ...type.subheadline, fontWeight: "600" as const, color: theme.colors.text },
  summary: { ...type.footnote, color: theme.colors.textMuted }
});
