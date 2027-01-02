import { useMemo } from "react";
import { View } from "react-native";
import type { Theme } from "@/types/theme.types";
import { radii, spacing } from "@/theme/tokens";
import { parseMarkdown } from "@/markdown/parseMarkdown";
import { hasSidewaysContent } from "@/markdown/sidewaysContent";
import { useThemedStyles } from "@/hooks/useThemedStyles";
import { MarkdownBlocks } from "@/components/markdown/MarkdownBlocks";

/** A bot's side of a direct chat: a left-aligned bubble that stops short of the right edge. */
export function ReplyBubble({ text }: { text: string }) {
  const styles = useThemedStyles(createStyles);
  const blocks = useMemo(() => parseMarkdown(text), [text]);
  return <View style={[styles.bubble, hasSidewaysContent(blocks) && styles.wide]}><MarkdownBlocks blocks={blocks} /></View>;
}

const createStyles = (theme: Theme) => ({
  bubble: { alignSelf: "flex-start" as const, maxWidth: "90%" as const, backgroundColor: theme.colors.userBubble, borderRadius: radii.lg + 2,
    paddingHorizontal: spacing.md + 2, paddingVertical: spacing.sm + 2 },
  /** A bubble sized by its contents would grow to a table's full width, instead of letting the table scroll. */
  wide: { width: "90%" as const }
});
