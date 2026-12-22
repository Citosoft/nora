import { Text, View } from "react-native";
import type { RemoteProviderUsage } from "@shared/types/remote-access/runtimeApi.types";
import type { Theme } from "@/types/theme.types";
import { layout, spacing, type } from "@/theme/tokens";
import { usageMeter } from "@/state/providerUsage";
import { relativeTime } from "@/state/relativeTime";
import { useThemedStyles } from "@/hooks/useThemedStyles";
import { ListRow } from "@/components/common/ListRow";
import { ListSection } from "@/components/common/ListSection";
import { ProviderIcon } from "@/components/common/ProviderIcon";
import { UsageMeterRow } from "./UsageMeterRow";

/** Everything one provider reports about its plan: limits first, then facts such as the plan name and credits. */
export function ProviderUsageSection({ usage, now }: { usage: RemoteProviderUsage; now: Date }) {
  const styles = useThemedStyles(createStyles);
  return (
    <View style={styles.section}>
      <View style={styles.heading}>
        <ProviderIcon kind={usage.kind} size={24} />
        <Text style={styles.name} accessibilityRole="header" numberOfLines={1}>{usage.label}</Text>
      </View>
      <ListSection footer={`Updated ${relativeTime(usage.fetchedAt, now)}`}>
        {usage.windows.map((window) => <UsageMeterRow key={window.id} meter={usageMeter(window)} />)}
        {usage.notice ? <ListRow key="notice" title={usage.notice} titleLines={0} /> : null}
        {usage.details.map((detail) => (
          <View key={`detail/${detail.label}`} style={styles.detail} accessible>
            <Text style={styles.detailLabel}>{detail.label}</Text>
            <Text style={styles.detailValue}>{detail.value}</Text>
          </View>
        ))}
      </ListSection>
    </View>
  );
}

const createStyles = (theme: Theme) => ({
  section: { gap: spacing.sm },
  heading: { flexDirection: "row" as const, alignItems: "center" as const, gap: spacing.sm, paddingHorizontal: layout.gutter + spacing.sm },
  detail: { minHeight: layout.rowHeight, flexDirection: "row" as const, alignItems: "center" as const, gap: spacing.md, paddingHorizontal: layout.gutter, paddingVertical: spacing.sm },
  detailLabel: { ...type.body, color: theme.colors.text },
  detailValue: { ...type.body, flex: 1, textAlign: "right" as const, color: theme.colors.textMuted },
  name: { ...type.headline, flex: 1, color: theme.colors.text }
});
