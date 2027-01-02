import { Text } from "react-native";
import type { ConnectorPromptProps } from "@/types/connectors.types";
import type { Theme } from "@/types/theme.types";
import { type } from "@/theme/tokens";
import { PromptCard } from "@/components/approvals/PromptCard";
import { useConnectorRequest } from "@/hooks/useConnectorRequest";
import { useThemedStyles } from "@/hooks/useThemedStyles";
import { Banner } from "@/components/common/Banner";
import { Button } from "@/components/common/Button";
import { ConnectorSignIn } from "./ConnectorSignIn";

/** A service an agent is waiting to use, which needs the user's sign-in first. The agent goes on by itself once it is connected. */
export function ConnectorAuthCard({ prompt, fold, position }: ConnectorPromptProps) {
  const styles = useThemedStyles(createStyles);
  const { sending, error, send } = useConnectorRequest();
  return (
    <PromptCard icon="link" title={`Connect ${prompt.connectorName}`} fold={fold} accessibilityLabel={`Connect ${prompt.connectorName}`}
      summary={[position, "Sign in to let this chat use it"].filter(Boolean).join(" · ")}>
      {prompt.message ? <Text style={styles.message}>{prompt.message}</Text> : null}
      <ConnectorSignIn name={prompt.connectorName} target={{ kind: "connector", connectorId: prompt.connectorId }} />
      {error ? <Banner tone="danger" title="Not sent" message={error} /> : null}
      <Button label="Not now" variant="ghost" compact disabled={sending !== null} onPress={() => void send({ kind: "answer", answer: { kind: "decline", promptId: prompt.id } })} />
    </PromptCard>
  );
}

const createStyles = (theme: Theme) => ({
  message: { ...type.subheadline, color: theme.colors.text }
});
