import { useState } from "react";
import { Text, View } from "react-native";
import type { ApprovalRequest, RequestResponse } from "@shared/types/conversation/contracts.types";
import type { ApprovalOption } from "@/types/approval.types";
import type { Theme } from "@/types/theme.types";
import type { ButtonVariant } from "@/components/common/Button";
import { spacing, type } from "@/theme/tokens";
import { approvalHint, approvalLayout } from "@/state/approvalOptions";
import { haptics } from "@/platform/haptics";
import { useThemedStyles } from "@/hooks/useThemedStyles";
import { Button } from "@/components/common/Button";
import { ApprovalDetailsView } from "./ApprovalDetailsView";

function variantFor(intent: ApprovalOption["intent"]): ButtonVariant {
  if (intent === "allow") return "primary";
  return intent === "deny" ? "danger" : "secondary";
}

interface ApprovalRequestCardProps {
  request: Pick<ApprovalRequest, "details" | "options">;
  disabled: boolean;
  busy: boolean;
  onDecide: (response: RequestResponse) => void;
}

/** What the agent wants to do, then Decline and Allow side by side; broader permissions stay behind "More options". */
export function ApprovalRequestCard({ request, disabled, busy, onDecide }: ApprovalRequestCardProps) {
  const styles = useThemedStyles(createStyles);
  const [showOthers, setShowOthers] = useState(false);
  const { pair, others } = approvalLayout(request.options);
  const choice = (option: ApprovalOption, variant: ButtonVariant, includeOnce: boolean) => {
    const hint = approvalHint(option, includeOnce);
    return (
      <View key={option.id} style={styles.option}>
        <Button label={option.label} variant={variant} disabled={disabled} busy={busy} accessibilityHint={hint ?? undefined}
          onPress={() => { haptics.select(); onDecide({ kind: "approval", optionId: option.id }); }} />
        {hint ? <Text style={styles.hint}>{hint}</Text> : null}
      </View>
    );
  };
  return (
    <View style={styles.body}>
      {request.details ? <ApprovalDetailsView details={request.details} /> : null}
      {pair ? (
        <View style={styles.pair}>
          <View style={styles.half}>{choice(pair.decline, "secondary", false)}</View>
          <View style={styles.half}>{choice(pair.allow, "primary", false)}</View>
        </View>
      ) : null}
      {pair && others.length ? <Button label={showOthers ? "Fewer options" : "More options"} variant="ghost" compact onPress={() => setShowOthers((value) => !value)} /> : null}
      {!pair || showOthers ? <View style={styles.others}>{others.map((option) => choice(option, pair ? "secondary" : variantFor(option.intent), true))}</View> : null}
    </View>
  );
}

const createStyles = (theme: Theme) => ({
  body: { gap: spacing.md },
  pair: { flexDirection: "row" as const, gap: spacing.sm },
  half: { flex: 1, minWidth: 0 },
  others: { gap: spacing.sm },
  option: { gap: spacing.xs },
  hint: { ...type.caption, color: theme.colors.textMuted, textAlign: "center" as const }
});
