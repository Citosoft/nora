import { memo } from "react";
import { Text, View } from "react-native";
import { chatConnectorOffers } from "@shared/connectors/chatOffers";
import type { BubbleColors } from "@/types/bot.types";
import type { TimelineItemOf } from "@/types/conversationState.types";
import type { Theme } from "@/types/theme.types";
import { spacing, type } from "@/theme/tokens";
import { messageText } from "@/state/timelineEntries";
import { useThemedStyles } from "@/hooks/useThemedStyles";
import { ConnectorOffer } from "@/components/connectors/ConnectorOffer";
import { SpeakerAvatar } from "@/components/common/SpeakerAvatar";
import { Markdown } from "@/components/markdown/Markdown";
import { MessageActions } from "./MessageActions";
import { ReplyBubble } from "./ReplyBubble";
import { UserBubble } from "./UserBubble";

interface MessageItemProps {
  item: TimelineItemOf<"message">;
  closing: boolean;
  /** Set in a bot's own chat: both sides are bubbles, and replies need no name because only one bot is talking. */
  bubble: BubbleColors | null;
}

/** User messages as right-aligned bubbles; assistant replies as full-width Markdown that updates in place while streaming. */
export const MessageItem = memo(function MessageItem({ item, closing, bubble }: MessageItemProps) {
  const styles = useThemedStyles(createStyles);
  const text = messageText(item);
  if (item.role === "user") {
    return <UserBubble colors={bubble} text={text} attachments={item} />;
  }
  // Only a bot offers connections, as plain lines at the end of a finished reply; cards take their place.
  const offers = item.complete && (bubble || item.author) ? chatConnectorOffers(text) : undefined;
  const body = offers?.body ?? text;
  return (
    <View style={styles.assistant} accessibilityLiveRegion={item.complete ? "none" : "polite"}>
      {item.author && !bubble ? (
        <View style={styles.author}>
          <SpeakerAvatar botId={item.author.botId} avatar={item.author.avatar} name={item.author.name} size={22} />
          <Text style={styles.authorName}>{item.author.name}</Text>
        </View>
      ) : null}
      {!body ? null : bubble ? <ReplyBubble text={body} /> : <Markdown text={body} />}
      {offers?.services.map((service) => <ConnectorOffer key={service.id} service={service} />)}
      {!item.complete ? <View style={styles.cursor} accessibilityLabel="Writing" /> : null}
      {closing && body ? <MessageActions text={body} /> : null}
    </View>
  );
});

const createStyles = (theme: Theme) => ({
  assistant: { gap: spacing.sm },
  author: { flexDirection: "row" as const, alignItems: "center" as const, gap: spacing.sm },
  authorName: { ...type.subheadline, fontWeight: "600" as const, color: theme.colors.text },
  cursor: { width: 10, height: 10, borderRadius: 5, backgroundColor: theme.colors.text, opacity: 0.6 }
});
