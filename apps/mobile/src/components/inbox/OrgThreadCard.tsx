import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { ORG_LIMITS } from "@shared/org-server/constants";
import type { SharedThreadMessage } from "@shared/types/org-server/threads.types";
import type { OrgThreadCardProps } from "@/types/inbox.types";
import type { Theme } from "@/types/theme.types";
import { hairline, layout, radii, spacing, type } from "@/theme/tokens";
import { relativeTime } from "@/state/relativeTime";
import { errorMessage } from "@shared/remote-access/client/remoteRequestError";
import { useNow } from "@/hooks/useNow";
import { useTheme } from "@/hooks/useTheme";
import { useThemedStyles } from "@/hooks/useThemedStyles";
import { Banner } from "@/components/common/Banner";
import { Button } from "@/components/common/Button";
import { Icon } from "@/components/common/Icon";
import { IconTile } from "@/components/common/IconTile";
import { TextField } from "@/components/common/TextField";

/** A shared organisation thread card in the mobile inbox with expandable full history and inline reply. */
export function OrgThreadCard({ item, gate, onLoadHistory, onReply }: OrgThreadCardProps) {
  const styles = useThemedStyles(createStyles);
  const { colors } = useTheme();
  const now = useNow();
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [messages, setMessages] = useState<readonly SharedThreadMessage[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const toggleHistory = async (): Promise<void> => {
    if (historyOpen) {
      setHistoryOpen(false);
      return;
    }
    setHistoryOpen(true);
    if (messages !== null || loadingHistory) return;
    setLoadingHistory(true);
    setError(null);
    try {
      const detail = await onLoadHistory({ server: item.server, orgId: item.orgId, threadId: item.threadId });
      setMessages(detail.messages);
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setLoadingHistory(false);
    }
  };

  const submit = async (): Promise<void> => {
    const body = draft.trim();
    if (!body || sending || !gate.enabled) return;
    setSending(true);
    setError(null);
    try {
      await onReply({
        server: item.server,
        orgId: item.orgId,
        threadId: item.threadId,
        body
      });
      setDraft("");
      if (historyOpen) {
        const refreshed = await onLoadHistory({ server: item.server, orgId: item.orgId, threadId: item.threadId });
        setMessages(refreshed.messages);
      }
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setSending(false);
    }
  };

  return (
    <View style={styles.card} accessibilityLabel={`Shared thread: ${item.title}`}>
      <View style={styles.header}>
        <IconTile
          icon="people-outline"
          color={item.hasUnreadMention ? colors.tones.attention.solid : colors.accent}
          size={layout.iconTile}
        />
        <View style={styles.headerText}>
          <Text style={styles.org} numberOfLines={1}>
            {item.orgName} · {item.hasUnreadMention ? "Mentioned you" : `${item.unreadCount} unread`}
          </Text>
          <Text style={styles.meta}>{relativeTime(item.occurredAt, now)}</Text>
        </View>
      </View>

      <Text style={styles.title} accessibilityRole="header">{item.title}</Text>

      {!historyOpen && item.preview ? (
        <View style={styles.bodyBox}>
          <Text style={styles.body} numberOfLines={3}>
            {item.authorName ? `${item.authorName}: ` : ""}{item.preview}
          </Text>
        </View>
      ) : null}

      {gate.enabled ? (
        <>
          <Pressable style={styles.historyToggle} onPress={() => void toggleHistory()}>
            <Icon name={historyOpen ? "chevron-up" : "chevron-down"} size={16} color={colors.accent} />
            <Text style={styles.historyToggleText}>
              {historyOpen ? "Hide thread history" : "View full thread"}
            </Text>
          </Pressable>

          {historyOpen ? (
            <View style={styles.historyList}>
              {loadingHistory ? (
                <Text style={styles.meta}>Loading history…</Text>
              ) : messages && messages.length > 0 ? (
                messages.map((msg) => (
                  <View key={msg.seq} style={msg.authorKind === "assistant" ? styles.aiMessage : styles.humanMessage}>
                    <Text style={styles.msgHeader}>
                      {msg.authorName}{msg.authorKind === "assistant" ? " · AI" : ""}
                    </Text>
                    <Text style={styles.body}>{msg.body}</Text>
                  </View>
                ))
              ) : (
                <Text style={styles.meta}>No messages yet.</Text>
              )}
            </View>
          ) : null}

          <TextField
            label="Reply to the thread"
            hideLabel
            placeholder="Reply to the thread…"
            value={draft}
            onChangeText={setDraft}
            maxLength={ORG_LIMITS.sharedThreadMessageBodyMaxLength}
          />

          <Button
            label="Reply"
            variant="primary"
            disabled={!draft.trim() || sending}
            busy={sending}
            onPress={() => void submit()}
          />
        </>
      ) : (
        <Banner tone="neutral" title="Open on your computer" message={gate.reason} />
      )}

      {error ? <Banner tone="danger" title="Could not update thread" message={error} /> : null}
    </View>
  );
}

const createStyles = (theme: Theme) => ({
  card: {
    borderRadius: radii.xl,
    backgroundColor: theme.colors.surface,
    padding: spacing.lg,
    gap: spacing.md,
    borderWidth: hairline,
    borderColor: theme.colors.cardBorder,
    boxShadow: `0px 2px 14px ${theme.colors.shadow}`
  },
  header: { flexDirection: "row" as const, alignItems: "center" as const, gap: spacing.md },
  headerText: { flex: 1, minWidth: 0 },
  org: { ...type.subheadline, fontWeight: "600" as const, color: theme.colors.text },
  meta: { ...type.footnote, color: theme.colors.textMuted },
  title: { ...type.title3, color: theme.colors.text },
  bodyBox: {
    borderRadius: radii.md,
    backgroundColor: theme.colors.fill,
    padding: spacing.md
  },
  body: { ...type.body, color: theme.colors.text },
  historyToggle: {
    flexDirection: "row" as const,
    alignItems: "center" as const,
    gap: spacing.xs
  },
  historyToggleText: {
    ...type.subheadline,
    color: theme.colors.accent,
    fontWeight: "500" as const
  },
  historyList: {
    gap: spacing.sm
  },
  aiMessage: {
    borderRadius: radii.md,
    borderWidth: hairline,
    borderColor: theme.colors.separator,
    padding: spacing.md,
    gap: 4
  },
  humanMessage: {
    borderRadius: radii.md,
    backgroundColor: theme.colors.fill,
    padding: spacing.md,
    gap: 4
  },
  msgHeader: {
    ...type.footnote,
    fontWeight: "600" as const,
    color: theme.colors.textMuted
  }
});
