import { useState } from "react";
import { Linking, Pressable, Text, View } from "react-native";
import type { ApprovalAttachment, ApprovalDecision } from "@shared/types/org-server/approvals.types";
import { ORG_LIMITS } from "@shared/org-server/constants";
import type { OrgApprovalCardProps } from "@/types/inbox.types";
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

function openSafeLink(url: string): void {
  try {
    const parsed = new URL(url);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      void Linking.openURL(parsed.toString()).catch(() => undefined);
    }
  } catch {
    // Ignore malformed URLs.
  }
}

/** An organisation approval answered right from the phone, with document viewing and optional edits. */
export function OrgApprovalCard({ item, gate, onRespond }: OrgApprovalCardProps) {
  const styles = useThemedStyles(createStyles);
  const { colors } = useTheme();
  const now = useNow();
  const [comment, setComment] = useState("");
  const [expandedDoc, setExpandedDoc] = useState<number | null>(null);
  const [editingMessage, setEditingMessage] = useState(false);
  const [messageDraft, setMessageDraft] = useState(item.message);
  const [submitting, setSubmitting] = useState<ApprovalDecision | null>(null);
  const [error, setError] = useState<string | null>(null);

  const documents = item.attachments.filter((entry): entry is Extract<ApprovalAttachment, { kind: "document" }> => entry.kind === "document");
  const links = item.attachments.filter((entry): entry is Extract<ApprovalAttachment, { kind: "link" }> => entry.kind === "link");
  const hasMessageEdit = messageDraft !== item.message;
  const disabled = !gate.enabled || submitting !== null;

  const submit = async (decision: ApprovalDecision): Promise<void> => {
    if (disabled) return;
    setSubmitting(decision);
    setError(null);
    try {
      await onRespond({
        server: item.server,
        orgId: item.orgId,
        approvalId: item.approvalId,
        input: {
          decision,
          comment: comment.trim(),
          ...(decision === "approved" && hasMessageEdit ? { editedMessage: messageDraft } : {})
        }
      });
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setSubmitting(null);
    }
  };

  return (
    <View style={styles.card} accessibilityLabel={`Organisation approval: ${item.title}`}>
      <View style={styles.header}>
        <IconTile icon="shield-checkmark-outline" color={colors.tones.attention.solid} size={layout.iconTile} />
        <View style={styles.headerText}>
          <Text style={styles.org} numberOfLines={1}>{item.orgName} · {item.requestedBy}</Text>
          <Text style={styles.meta}>Expires {relativeTime(item.expiresAt, now)}</Text>
        </View>
      </View>

      <Text style={styles.title} accessibilityRole="header">{item.title}</Text>

      {editingMessage ? (
        <TextField
          label="Edit approved summary"
          value={messageDraft}
          onChangeText={setMessageDraft}
          multiline
          maxLength={ORG_LIMITS.approvalMessageMaxLength}
        />
      ) : messageDraft.trim() ? (
        <View style={styles.bodyBox}>
          <Text style={styles.body}>{messageDraft.trim()}</Text>
        </View>
      ) : null}

      {gate.enabled && item.message.trim() ? (
        <View style={styles.inlineRow}>
          <Button
            label={editingMessage ? "Done editing" : "Edit summary"}
            variant="ghost"
            compact
            onPress={() => setEditingMessage((current) => !current)}
          />
          {hasMessageEdit ? (
            <Button label="Reset" variant="ghost" compact onPress={() => setMessageDraft(item.message)} />
          ) : null}
        </View>
      ) : null}

      {documents.length > 0 ? (
        <View style={styles.attachmentList}>
          {documents.map((doc, index) => {
            const open = expandedDoc === index;
            return (
              <View key={`${doc.path ?? doc.title}-${index}`} style={styles.docBox}>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => setExpandedDoc(open ? null : index)}
                  style={styles.docHeader}
                >
                  <Icon name="document-text-outline" size={16} color={colors.textMuted} />
                  <Text style={styles.docTitle} numberOfLines={1}>{doc.title}</Text>
                  <Icon name={open ? "chevron-up" : "chevron-down"} size={16} color={colors.textMuted} />
                </Pressable>
                {open ? <Text style={styles.docContent}>{doc.content}</Text> : null}
              </View>
            );
          })}
        </View>
      ) : null}

      {links.length > 0 ? (
        <View style={styles.attachmentList}>
          {links.map((link) => (
            <Pressable
              key={link.url}
              accessibilityRole="link"
              onPress={() => openSafeLink(link.url)}
              style={styles.linkRow}
            >
              <Icon name="open-outline" size={15} color={colors.accent} />
              <Text style={styles.linkText} numberOfLines={1}>{link.label}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}

      {gate.enabled ? (
        <>
          <TextField
            label="Add a note (optional)"
            hideLabel
            placeholder="Add a note (optional)"
            value={comment}
            onChangeText={setComment}
            maxLength={ORG_LIMITS.approvalCommentMaxLength}
          />
          <View style={styles.actions}>
            <View style={styles.actionSlot}>
              <Button
                label="Reject"
                variant="secondary"
                disabled={disabled}
                busy={submitting === "rejected"}
                onPress={() => void submit("rejected")}
              />
            </View>
            <View style={styles.actionSlot}>
              <Button
                label={hasMessageEdit ? "Approve with edits" : "Approve"}
                variant="primary"
                disabled={disabled}
                busy={submitting === "approved"}
                onPress={() => void submit("approved")}
              />
            </View>
          </View>
        </>
      ) : (
        <Banner tone="neutral" title="Answer on your computer" message={gate.reason} />
      )}

      {error ? <Banner tone="danger" title="Not sent" message={error} /> : null}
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
  inlineRow: { flexDirection: "row" as const, alignItems: "center" as const, gap: spacing.sm },
  attachmentList: { gap: spacing.xs },
  docBox: {
    borderRadius: radii.md,
    borderWidth: hairline,
    borderColor: theme.colors.separator,
    padding: spacing.md,
    gap: spacing.sm
  },
  docHeader: { flexDirection: "row" as const, alignItems: "center" as const, gap: spacing.sm },
  docTitle: { ...type.subheadline, flex: 1, fontWeight: "500" as const, color: theme.colors.text },
  docContent: { ...type.footnote, color: theme.colors.text },
  linkRow: { flexDirection: "row" as const, alignItems: "center" as const, gap: spacing.xs, paddingVertical: 4 },
  linkText: { ...type.subheadline, color: theme.colors.accent, flex: 1 },
  actions: { flexDirection: "row" as const, gap: spacing.sm },
  actionSlot: { flex: 1 }
});
