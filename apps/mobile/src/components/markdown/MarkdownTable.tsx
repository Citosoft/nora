import { useMemo } from "react";
import { ScrollView, Text, View } from "react-native";
import type { MarkdownTableProps } from "@/types/markdown.types";
import type { Theme } from "@/types/theme.types";
import { hairline, radii, spacing, type } from "@/theme/tokens";
import { tableColumnWidths } from "@/markdown/tableColumns";
import { useThemedStyles } from "@/hooks/useThemedStyles";
import { MarkdownInline } from "./MarkdownInline";

/** A table that scrolls sideways when it is wider than the message. */
export function MarkdownTable({ header, rows }: MarkdownTableProps) {
  const styles = useThemedStyles(createStyles);
  const lines = useMemo(() => [header, ...rows], [header, rows]);
  const widths = useMemo(() => tableColumnWidths(lines), [lines]);
  return (
    <ScrollView horizontal style={styles.scroll} accessibilityLabel="Table">
      <View style={styles.table}>
        {lines.map((row, rowIndex) => (
          <View key={rowIndex} style={[styles.row, rowIndex === 0 && styles.header]}>
            {widths.map((width, column) => (
              <Text key={column} style={[styles.cell, { width }, rowIndex === 0 && styles.headerText]} selectable>
                <MarkdownInline nodes={row[column] ?? []} />
              </Text>
            ))}
          </View>
        ))}
      </View>
    </ScrollView>
  );
}

const createStyles = (theme: Theme) => ({
  scroll: { flexGrow: 0 },
  table: { borderWidth: hairline, borderColor: theme.colors.separator, borderRadius: radii.sm, overflow: "hidden" as const },
  row: { flexDirection: "row" as const, borderTopWidth: hairline, borderTopColor: theme.colors.separator },
  header: { borderTopWidth: 0, backgroundColor: theme.colors.codeBackground },
  headerText: { fontWeight: "700" as const },
  cell: { ...type.body, lineHeight: 23, color: theme.colors.text, padding: spacing.sm }
});
