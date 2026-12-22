import type { ReactNode } from "react";
import { Text, View } from "react-native";
import type { Theme } from "@/types/theme.types";
import { radii, spacing, type } from "@/theme/tokens";
import { useThemedStyles } from "@/hooks/useThemedStyles";
import type { MessageAttachments } from "@shared/types/conversation/messageAttachments.types";
import type { BubbleColors } from "@/types/bot.types";
import { MessageAttachmentChips } from "./MessageAttachmentChips";

interface UserBubbleProps {
  text: string;
  /** Files and referenced chats sent with the message, shown above the text. */
  attachments?: MessageAttachments;
  /** Sent messages are solid; unsent ones are faded until the computer confirms them, and outlined in red when delivery failed. */
  delivery?: "sent" | "pending" | "failed";
  /** The bot's colours in its own chat. */
  colors?: BubbleColors | null;
  /** Shown under the bubble, right-aligned (delivery status and actions). */
  children?: ReactNode;
}

/** The user's own message: a right-aligned bubble with room on the left so it never spans the full column. */
export function UserBubble({ text, attachments, delivery = "sent", colors, children }: UserBubbleProps) {
  const styles = useThemedStyles(createStyles);
  return (
    <View style={styles.row}>
      {attachments ? <View style={delivery === "pending" && styles.pending}><MessageAttachmentChips {...attachments} /></View> : null}
      {/* A message of only attachments has no text bubble. */}
      {text.trim() ? <View style={[styles.bubble, colors && { backgroundColor: colors.background }, delivery === "pending" && styles.pending, delivery === "failed" && styles.failed]}
        accessibilityLabel={delivery === "sent" ? `You said: ${text}` : undefined}>
        <Text style={[styles.text, colors && { color: colors.text }]} selectable>{text}</Text>
      </View> : null}
      {children}
    </View>
  );
}

const createStyles = (theme: Theme) => ({
  row: { alignItems: "flex-end" as const, gap: spacing.xs, paddingLeft: 48 },
  bubble: { backgroundColor: theme.colors.userBubble, borderRadius: radii.lg + 2, paddingHorizontal: spacing.md + 2, paddingVertical: spacing.sm + 2 },
  pending: { opacity: 0.6 },
  failed: { borderWidth: 1, borderColor: theme.colors.danger },
  text: { ...type.body, lineHeight: 21, color: theme.colors.userBubbleText }
});
