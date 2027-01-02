import { useState } from "react";
import { Linking, Text, View } from "react-native";
import type { ConnectorTarget } from "@/types/connectors.types";
import type { Theme } from "@/types/theme.types";
import { spacing, type } from "@/theme/tokens";
import { connectionOf } from "@/state/connectors";
import { useConnectorRequest } from "@/hooks/useConnectorRequest";
import { useConnectors } from "@/hooks/useConnectors";
import { useThemedStyles } from "@/hooks/useThemedStyles";
import { Banner } from "@/components/common/Banner";
import { Button } from "@/components/common/Button";
import { TextField } from "@/components/common/TextField";

interface ConnectorSignInProps {
  name: string;
  target: ConnectorTarget;
}

/**
 * Signs the computer in to a service from here. The service's page ends at an address on the computer itself, which only opens
 * there, so anywhere else the user brings that address back. On the computer's own browser it finishes without the last step.
 */
export function ConnectorSignIn({ name, target }: ConnectorSignInProps) {
  const styles = useThemedStyles(createStyles);
  const { gate, state } = useConnectors();
  const { sending, error, send } = useConnectorRequest();
  const [address, setAddress] = useState("");
  const { connector, signIn } = connectionOf(state, target);
  const busy = sending !== null;

  if (!gate.enabled) return <Banner tone="neutral" title="Connect it on your computer" message={gate.reason} />;
  if (connector?.status === "connected") return <Banner tone="success" title={`${name} is connected`} />;
  if (connector && !connector.canSignIn) return <Banner tone="neutral" title="Connect it on your computer" message={`${name} can only be signed in to in Nora on your computer.`} />;
  const problem = error ?? (signIn?.status === "failed" ? signIn.message : null);
  const notice = problem ? <Banner tone="danger" title={`${name} is not connected`} message={problem} /> : null;

  if (signIn?.status === "waiting" && connector) {
    const { url } = signIn;
    return (
      <View style={styles.steps}>
        <Text style={styles.text}>1. Sign in to {name} on its page.</Text>
        {/* The system browser, because an in-app one hides the address that has to be copied. */}
        <Button label="Open sign-in page" icon="open-outline" variant={address ? "secondary" : "primary"} onPress={() => void Linking.openURL(url)} />
        <Text style={styles.text}>2. It ends on a page that can't open, because it lives on your computer. Copy that page's whole address and paste it here.</Text>
        <TextField label="Address of the last page" hideLabel placeholder="http://127.0.0.1…" value={address} onChangeText={setAddress} keyboardType="url" autoCapitalize="none" autoCorrect={false} />
        {notice}
        <View style={styles.actions}>
          <View style={styles.half}><Button label="Cancel" disabled={busy} onPress={() => { setAddress(""); void send({ kind: "cancel-sign-in", connectorId: connector.id }); }} /></View>
          <View style={styles.half}><Button label="Finish" variant={address ? "primary" : "secondary"} busy={sending === "finish-sign-in"} disabled={busy || !address.trim()}
            onPress={() => void send({ kind: "finish-sign-in", connectorId: connector.id, callbackUrl: address.trim() })} /></View>
        </View>
      </View>
    );
  }
  const underWay = signIn?.status === "starting" || signIn?.status === "checking";
  return (
    <View style={styles.steps}>
      {notice}
      <Button label={signIn?.status === "checking" ? "Finishing sign-in…" : underWay ? "Preparing sign-in…" : problem ? "Try again" : `Connect ${name}`} icon="link" variant="primary" busy={busy || underWay}
        disabled={!state} onPress={() => { setAddress(""); void send(connector ? { kind: "sign-in", connectorId: connector.id } : target.kind === "service" ? { kind: "connect", galleryId: target.galleryId } : { kind: "sign-in", connectorId: target.connectorId }); }} />
    </View>
  );
}

const createStyles = (theme: Theme) => ({
  steps: { gap: spacing.md },
  text: { ...type.subheadline, color: theme.colors.text },
  actions: { flexDirection: "row" as const, gap: spacing.sm },
  half: { flex: 1, minWidth: 0 }
});
