import { useMemo, useState } from "react";
import { Pressable, Text, View } from "react-native";
import type { TimelineItemOf } from "@/types/conversationState.types";
import type { Theme } from "@/types/theme.types";
import { layout, radii, spacing, type } from "@/theme/tokens";
import { fileChangesOf, totalCounts } from "@/state/fileChanges";
import { useTheme } from "@/hooks/useTheme";
import { useThemedStyles } from "@/hooks/useThemedStyles";
import { Icon } from "@/components/common/Icon";
import { ChangeCounts } from "./ChangeCounts";
import { DiffViewer } from "./DiffViewer";

/** What a turn changed, in one tappable row that opens the diff. */
export function ChangesCard({ item }: { item: TimelineItemOf<"changes"> | TimelineItemOf<"review"> }) {
  const styles = useThemedStyles(createStyles);
  const { colors } = useTheme();
  const [open, setOpen] = useState(false);
  const changes = useMemo(() => fileChangesOf(item), [item]);
  if (!changes.length) return item.kind === "review" && item.result.status === "unavailable" ? <Text style={styles.muted}>Changes couldn't be reviewed for this task.</Text> : null;
  const label = `${changes.length} ${changes.length === 1 ? "file" : "files"} changed`;
  const counts = totalCounts(changes);
  return (
    <>
      <Pressable accessibilityRole="button" accessibilityLabel={`Review changes, ${label}`} onPress={() => setOpen(true)} style={({ pressed }) => [styles.card, pressed && styles.pressed]}>
        <Icon name="git-compare-outline" size={18} color={colors.textMuted} />
        <Text style={styles.label} numberOfLines={1}>{label}</Text>
        {counts ? <ChangeCounts counts={counts} /> : null}
        <View style={styles.spacer} />
        <Text style={styles.review}>Review</Text>
        <Icon name="chevron-forward" size={16} color={colors.textMuted} />
      </Pressable>
      <DiffViewer changes={changes} visible={open} onClose={() => setOpen(false)} />
    </>
  );
}

const createStyles = (theme: Theme) => ({
  card: { minHeight: layout.minTouchTarget, flexDirection: "row" as const, alignItems: "center" as const, gap: spacing.sm, paddingHorizontal: spacing.lg, paddingVertical: spacing.sm, borderRadius: radii.md, backgroundColor: theme.colors.codeBackground },
  pressed: { opacity: 0.6 },
  label: { ...type.subheadline, fontWeight: "500" as const, color: theme.colors.text, flexShrink: 1 },
  spacer: { flex: 1 },
  review: { ...type.subheadline, color: theme.colors.textMuted },
  muted: { ...type.subheadline, color: theme.colors.textMuted }
});
