import { memo } from "react";
import { Text, View } from "react-native";
import type { MarkdownBlock } from "@/types/markdown.types";
import type { Theme } from "@/types/theme.types";
import { hairline, spacing, type } from "@/theme/tokens";
import { useThemedStyles } from "@/hooks/useThemedStyles";
import { CodeBlock } from "./CodeBlock";
import { MarkdownTable } from "./MarkdownTable";
import { MarkdownInline } from "./MarkdownInline";

const headingStyles = [type.title2, type.title3, type.headline, type.headline, type.headline, type.headline];

/** Parsed Markdown drawn with native views, never HTML. */
export const MarkdownBlocks = memo(function MarkdownBlocks({ blocks }: { blocks: readonly MarkdownBlock[] }) {
  return <View style={{ gap: spacing.sm }}>{blocks.map((block, index) => <Block key={index} block={block} />)}</View>;
});

function Block({ block }: { block: MarkdownBlock }) {
  const styles = useThemedStyles(createStyles);
  switch (block.kind) {
    case "heading":
      return <Text accessibilityRole="header" style={[styles.text, headingStyles[block.level - 1] ?? type.headline, styles.heading]}>
        <MarkdownInline nodes={block.inline} /></Text>;
    case "paragraph":
      return <Text style={styles.text} selectable><MarkdownInline nodes={block.inline} /></Text>;
    case "code":
      return <CodeBlock text={block.text} language={block.language} />;
    case "list":
      return (
        <View style={{ gap: spacing.xs }}>
          {block.items.map((item, index) => (
            <View key={index} style={styles.listRow}>
              <Text style={styles.text}>{block.ordered ? `${block.start + index}.` : "•"}</Text>
              <Text style={[styles.text, styles.item]} selectable><MarkdownInline nodes={item} /></Text>
            </View>
          ))}
        </View>
      );
    case "quote":
      return <View style={styles.quote}><Text style={[styles.text, styles.muted]} selectable><MarkdownInline nodes={block.inline} /></Text></View>;
    case "table":
      return <MarkdownTable header={block.header} rows={block.rows} />;
    case "rule":
      return <View style={styles.rule} />;
  }
}

const createStyles = (theme: Theme) => ({
  text: { ...type.body, lineHeight: 23, color: theme.colors.text },
  heading: { marginTop: spacing.xs },
  muted: { color: theme.colors.textMuted },
  /** Shrinks instead of flexing from zero: in a bubble as wide as its text, a zero starting width wraps one letter per line on iOS. */
  item: { flexShrink: 1 },
  listRow: { flexDirection: "row" as const, gap: spacing.sm },
  quote: { borderLeftWidth: 3, borderLeftColor: theme.colors.separator, paddingLeft: spacing.md },
  rule: { height: hairline, backgroundColor: theme.colors.separator }
});
