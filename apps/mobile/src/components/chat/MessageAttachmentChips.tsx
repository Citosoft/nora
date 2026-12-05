import { Text, View } from "react-native";
import type { MessageAttachments } from "@shared/types/conversation/messageAttachments.types";
import type { Theme } from "@/types/theme.types";
import { hairline, radii, spacing, type } from "@/theme/tokens";
import { useTheme } from "@/hooks/useTheme";
import { useThemedStyles } from "@/hooks/useThemedStyles";
import { Icon } from "@/components/common/Icon";

/** The files and referenced chats sent with a user message. They live on the computer, so the phone shows names rather than previews. */
export function MessageAttachmentChips({ attachments = [], threadReferences = [] }: MessageAttachments) {
  const styles = useThemedStyles(createStyles);
  const { colors } = useTheme();
  if (!attachments.length && !threadReferences.length) return null;
  const chips = [...attachments.map((file) => ({ id: file.id, label: file.name, icon: file.mimeType.startsWith("image/") ? "image-outline" as const : "document-text-outline" as const })),
    ...threadReferences.map((reference) => ({ id: reference.id, label: reference.title, icon: "chatbubbles-outline" as const }))];
  return <View style={styles.list} accessibilityLabel={`Attached: ${chips.map((chip) => chip.label).join(", ")}`}>
    {chips.map((chip) => <View key={chip.id} style={styles.chip}>
      <Icon name={chip.icon} size={14} color={colors.textMuted} />
      <Text style={styles.label} numberOfLines={1}>{chip.label}</Text>
    </View>)}
  </View>;
}

const createStyles = (theme: Theme) => ({
  list: { flexDirection: "row" as const, flexWrap: "wrap" as const, justifyContent: "flex-end" as const, gap: spacing.xs },
  chip: { flexDirection: "row" as const, alignItems: "center" as const, gap: spacing.xs, maxWidth: 220, paddingHorizontal: spacing.sm, paddingVertical: spacing.xs,
    borderRadius: radii.md, backgroundColor: theme.colors.surface, borderWidth: hairline, borderColor: theme.colors.separator },
  label: { ...type.footnote, flexShrink: 1, color: theme.colors.text }
});
