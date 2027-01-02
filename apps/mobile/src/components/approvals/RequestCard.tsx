import { Text } from "react-native";
import type { RuntimeRequest } from "@shared/types/conversation/contracts.types";
import type { RequestCardFold } from "@/types/approval.types";
import type { CapabilityGate } from "@shared/types/remote-access/client/runtimeSession.types";
import type { CommandRunner } from "@/types/pendingCommand.types";
import type { Theme } from "@/types/theme.types";
import { type } from "@/theme/tokens";
import { relativeTime } from "@/state/relativeTime";
import { useNow } from "@/hooks/useNow";
import { useRequestDecision } from "@/hooks/useRequestDecision";
import { useThemedStyles } from "@/hooks/useThemedStyles";
import { Banner } from "@/components/common/Banner";
import { Button } from "@/components/common/Button";
import { ApprovalRequestCard } from "./ApprovalRequestCard";
import { PromptCard } from "./PromptCard";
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
  const now = useNow();
  const { decide, busy, error } = useRequestDecision(runner, { runtimeId, conversationId, requestId: request.id });
  const responding = request.status === "responding";
  const disabled = !gate.enabled || responding;
  const onDecide = (response: Parameters<typeof decide>[0]): void => void decide(response);
  const approval = request.kind === "approval";
  const kind = approval ? "Needs your approval" : "Nora has a question";
  const summary = [context ?? kind, `Expires ${relativeTime(request.expiresAt, now)}`].join(" · ");
  return (
    <PromptCard icon={approval ? "hand-left" : "chatbubble-ellipses"} title={request.title} summary={position ? `${position} · ${summary}` : summary}
      accessibilityLabel={`${kind}: ${request.title}`} fold={fold}>
      {approval
        ? <ApprovalRequestCard request={request} disabled={disabled} busy={busy} onDecide={onDecide} />
        : <QuestionRequestCard request={request} disabled={disabled} busy={busy} onDecide={onDecide} />}
      {responding ? <Text style={styles.muted}>Sending your answer to the agent…</Text> : null}
      {!gate.enabled ? <Banner tone="neutral" title="Answer on your computer" message={gate.reason} /> : null}
      {error ? <Banner tone="danger" title="Not sent" message={error} /> : null}
      {onOpenConversation ? <Button label="Open chat" icon="chatbubble-outline" variant="ghost" compact onPress={onOpenConversation}
        accessibilityLabel={`Open ${context ?? "chat"}`} /> : null}
    </PromptCard>
  );
}

const createStyles = (theme: Theme) => ({
  muted: { ...type.footnote, color: theme.colors.textMuted }
});
