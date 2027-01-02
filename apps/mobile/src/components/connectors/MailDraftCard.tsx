import { Text, View } from "react-native";
import type { MailDraft } from "@shared/types/connectors/authPrompt.types";
import type { ConnectorPromptProps } from "@/types/connectors.types";
import type { Theme } from "@/types/theme.types";
import { radii, spacing, type } from "@/theme/tokens";
import { useConnectorRequest } from "@/hooks/useConnectorRequest";
import { useThemedStyles } from "@/hooks/useThemedStyles";
import { PromptCard } from "@/components/approvals/PromptCard";
import { Banner } from "@/components/common/Banner";
import { Button } from "@/components/common/Button";

/** An email an agent wrote, exactly as it would be sent. Nothing goes out until the user sends it here. */
export function MailDraftCard({ prompt, draft, fold, position }: ConnectorPromptProps & { draft: MailDraft }) {
  const styles = useThemedStyles(createStyles);
  const { sending, error, send } = useConnectorRequest();
  const busy = sending !== null;
  const answer = (kind: "send-email" | "decline") => void send({ kind: "answer", answer: { kind, promptId: prompt.id } });
  return (
    <PromptCard icon="mail" title="Email draft" summary={[position, `To ${draft.to}`].filter(Boolean).join(" · ")} accessibilityLabel={`Email draft: ${draft.subject}`} fold={fold}>
      <View style={styles.message}>
        {([["From", draft.from], ["To", draft.to]] as const).map(([label, address]) => (
          <View key={label} style={styles.field}>
            <Text style={styles.label}>{label}</Text>
            <Text style={styles.address} selectable>{address}</Text>
          </View>
        ))}
        <Text style={styles.subject} selectable>{draft.subject}</Text>
        <Text style={styles.body} selectable>{draft.body}</Text>
      </View>
      {error ? <Banner tone="danger" title="Not sent" message={error} /> : null}
      <View style={styles.actions}>
        <View style={styles.half}><Button label="Don't send" disabled={busy} onPress={() => answer("decline")} /></View>
        <View style={styles.half}><Button label="Send email" variant="primary" busy={busy} onPress={() => answer("send-email")} /></View>
      </View>
    </PromptCard>
  );
}

const createStyles = (theme: Theme) => ({
  message: { gap: spacing.xs, backgroundColor: theme.colors.codeBackground, borderRadius: radii.md, padding: spacing.md + 2 },
  field: { flexDirection: "row" as const, gap: spacing.sm },
  label: { ...type.footnote, color: theme.colors.textMuted, width: 40 },
  address: { ...type.footnote, color: theme.colors.text, flex: 1 },
  subject: { ...type.headline, color: theme.colors.text, marginTop: spacing.sm },
  body: { ...type.subheadline, color: theme.colors.text },
  actions: { flexDirection: "row" as const, gap: spacing.sm },
  half: { flex: 1, minWidth: 0 }
});
