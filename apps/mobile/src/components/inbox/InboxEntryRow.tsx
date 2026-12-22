import { useState } from "react";
import { View, type ViewStyle } from "react-native";
import type { InboxEntryRowProps } from "@/types/inbox.types";
import { inboxTier } from "@shared/inbox/projection";
import { shortTime } from "@/state/relativeTime";
import { describeInboxEntry, inboxEntryOptions } from "@/state/inbox";
import { useTheme } from "@/hooks/useTheme";
import { Button } from "@/components/common/Button";
import { ActionSheet } from "@/components/common/ActionSheet";
import { SpeakerAvatar } from "@/components/common/SpeakerAvatar";
import { IconTile } from "@/components/common/IconTile";
import { ListRow } from "@/components/common/ListRow";
import { StatusDot } from "@/components/common/StatusDot";
import { layout, radii, spacing } from "@/theme/tokens";

/** A finished conversation, a workflow run or a connector. Finished conversations open; a long press offers read, done and snooze. */
export function InboxEntryRow({ item, now, onOpen, onCommand }: InboxEntryRowProps) {
  const { colors } = useTheme();
  const [menu, setMenu] = useState(false);
  const entry = describeInboxEntry(item);
  const opens = item.kind === "outcome";
  const options = onCommand ? inboxEntryOptions(item, now, onCommand) : [];
  const unread = inboxTier(item) === "update" && !item.readAt;
  const bot = item.kind === "outcome" ? item.conversation.bot : undefined;
  const iconColor = entry.tone === "warning" ? colors.tones.attention.solid : entry.tone === "danger" ? colors.danger : colors.accent;
  return (
    <>
      <ListRow title={entry.title} subtitle={entry.detail} value={shortTime(item.occurredAt, now)}
        accessibilityLabel={[entry.title, unread ? "Unread" : null, entry.detail].filter(Boolean).join(", ")}
        leading={
          <View>
            {bot ? <SpeakerAvatar botId={bot.botId} avatar={bot.avatar} name={bot.name} size={29} /> : <IconTile icon={entry.icon} color={iconColor} />}
            {unread ? <View style={[unreadBadge, { backgroundColor: colors.composer }]}><StatusDot tone="active" /></View> : null}
          </View>
        }
        accessory={opens ? "chevron" : "none"} onPress={opens ? () => onOpen(item) : undefined}
        onLongPress={options.length ? () => setMenu(true) : undefined} accessibilityHint={options.length ? "Long press for more actions" : undefined} />
      {item.kind === "workflow" && item.decision && onCommand ? <View style={decisionButtons}>
        {(["Approve", "Reject"] as const).map(label => <Button key={label} label={label} compact onPress={() => {
          if (item.decision) onCommand({ kind: "workflow-decision", requestId: item.decision.id, approved: label === "Approve" });
        }} />)}
      </View> : null}
      <ActionSheet visible={menu} title={entry.title} options={options} onClose={() => setMenu(false)} />
    </>
  );
}

/** The unread dot sits on the icon's corner, ringed in the card's colour, so read and unread rows stay aligned. */
const unreadBadge: ViewStyle = { position: "absolute", top: -5, right: -5, padding: 2, borderRadius: radii.pill };
/** Under the row's title, clear of the card's edges. */
const decisionButtons: ViewStyle = { flexDirection: "row", gap: spacing.sm, paddingLeft: layout.iconRowInset, paddingRight: layout.gutter, paddingBottom: spacing.md };
