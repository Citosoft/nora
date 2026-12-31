import { Pressable, Text, View } from "react-native";
import type { RuntimeRequest } from "@shared/types/conversation/contracts.types";
import type { RequestCardFold } from "@/types/approval.types";
import type { CapabilityGate } from "@shared/types/remote-access/client/runtimeSession.types";
import type { CommandRunner } from "@/types/pendingCommand.types";
import type { Theme } from "@/types/theme.types";
import { hairline, layout, radii, spacing, type } from "@/theme/tokens";
import { relativeTime } from "@/state/relativeTime";
import { useNow } from "@/hooks/useNow";
import { useRequestDecision } from "@/hooks/useRequestDecision";
import { useTheme } from "@/hooks/useTheme";
import { useThemedStyles } from "@/hooks/useThemedStyles";
import { Banner } from "@/components/common/Banner";
import { Button } from "@/components/common/Button";
import { Icon } from "@/components/common/Icon";
import { IconTile } from "@/components/common/IconTile";
import { ApprovalRequestCard } from "./ApprovalRequestCard";
import { QuestionRequestCard } from "./QuestionRequestCard";

interface RequestCardProps {
  runtimeId: string;
  conversationId: string;
  request: RuntimeRequest;
  runner: CommandRunner;
  gate: CapabilityGate;
  /** Shown above the title in cross-conversation lists. */
  context?: string;
  /** Adds an "Open chat" link (cross-conversation lists). */
  onOpenConversation?: () => void;
  fold?: RequestCardFold;
  /** Which of several waiting requests this is, e.g. "1 of 3". */
  position?: string | null;
}

/** A pending approval or question; the decision is recorded on the runtime, which keeps the audit trail. */
export function RequestCard({ runtimeId, conversationId, request, runner, gate, context, onOpenConversation, fold, position }: RequestCardProps) {
  const styles = useThemedStyles(createStyles);
  const { colors } = useTheme();
  const now = useNow();
  const { decide, busy, error } = useRequestDecision(runner, { runtimeId, conversationId, requestId: request.id });
  const responding = request.status === "responding";
  const disabled = !gate.enabled || responding;
  const onDecide = (response: Parameters<typeof decide>[0]): void => void decide(response);
  const approval = request.kind === "approval";
  const kind = approval ? "Needs your approval" : "Nora has a question";
  const summary = [context ?? kind, `Expires ${relativeTime(request.expiresAt, now)}`].join(" · ");
  const header = (
    <>
      <IconTile icon={approval ? "hand-left" : "chatbubble-ellipses"} color={colors.tones.attention.solid} size={layout.iconTile} />
      <View style={styles.headerText}>
        <Text style={styles.title} accessibilityRole="header" numberOfLines={fold?.folded ? 1 : 3}>{request.title}</Text>
        <Text style={styles.muted} numberOfLines={1}>{position ? `${position} · ${summary}` : summary}</Text>
      </View>
      {fold ? <Icon name={fold.folded === Boolean(fold.docked) ? "chevron-up" : "chevron-down"} size={18} color={colors.textMuted} /> : null}
    </>
  );
  return (
    <View style={styles.card} accessibilityLabel={`${approval ? "Approval needed" : "Question"}: ${request.title}`}>
      {fold ? (
        <Pressable accessibilityRole="button" accessibilityLabel={`${kind}: ${request.title}`} accessibilityState={{ expanded: !fold.folded }} onPress={fold.onToggle}
          style={({ pressed }) => [styles.header, pressed && styles.pressed]}>{header}</Pressable>
      ) : <View style={styles.header}>{header}</View>}
      {/* Folding only hides the body, so a half-finished answer is still there when the card opens again. */}
      <View style={fold?.folded ? styles.hidden : styles.body}>
        {approval
          ? <ApprovalRequestCard request={request} disabled={disabled} busy={busy} onDecide={onDecide} />
          : <QuestionRequestCard request={request} disabled={disabled} busy={busy} onDecide={onDecide} />}
        {responding ? <Text style={styles.muted}>Sending your answer to the agent…</Text> : null}
        {!gate.enabled ? <Banner tone="neutral" title="Answer on your computer" message={gate.reason} /> : null}
        {error ? <Banner tone="danger" title="Not sent" message={error} /> : null}
        {onOpenConversation ? <Button label="Open chat" icon="chatbubble-outline" variant="ghost" compact onPress={onOpenConversation}
          accessibilityLabel={`Open ${context ?? "chat"}`} /> : null}
      </View>
    </View>
  );
}

const createStyles = (theme: Theme) => ({
  card: { borderRadius: radii.xl, backgroundColor: theme.colors.surface, padding: spacing.lg, gap: spacing.md,
    borderWidth: hairline, borderColor: theme.colors.cardBorder, boxShadow: `0px 2px 14px ${theme.colors.shadow}` },
  header: { flexDirection: "row" as const, alignItems: "center" as const, gap: spacing.md },
  pressed: { opacity: 0.6 },
  headerText: { flex: 1, minWidth: 0, gap: spacing.xxs },
  body: { gap: spacing.md },
  hidden: { display: "none" as const },
  title: { ...type.headline, color: theme.colors.text },
  muted: { ...type.footnote, color: theme.colors.textMuted }
});
