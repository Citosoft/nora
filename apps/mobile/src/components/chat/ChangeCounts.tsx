import { Text } from "react-native";
import type { DiffLineCounts } from "@shared/types/conversation/diff.types";
import type { Theme } from "@/types/theme.types";
import { type } from "@/theme/tokens";
import { useThemedStyles } from "@/hooks/useThemedStyles";

export function ChangeCounts({ counts }: { counts: DiffLineCounts }) {
  const styles = useThemedStyles(createStyles);
  return (
    <Text style={styles.counts} accessibilityLabel={`${counts.additions} added, ${counts.deletions} removed`}>
      <Text style={styles.added}>+{counts.additions}</Text> <Text style={styles.removed}>−{counts.deletions}</Text>
    </Text>
  );
}

const createStyles = (theme: Theme) => ({
  counts: { ...type.footnote, fontWeight: "600" as const },
  added: { color: theme.colors.tones.success.text },
  removed: { color: theme.colors.tones.danger.text }
});
