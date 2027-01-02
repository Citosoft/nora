import { Text, View } from "react-native";
import type { Theme } from "@/types/theme.types";
import { monospaceFont, radii, spacing, type } from "@/theme/tokens";
import { useThemedStyles } from "@/hooks/useThemedStyles";
import { Button } from "@/components/common/Button";
import { Inset } from "@/components/common/Inset";

interface FingerprintStepProps { host: string; fingerprint: string; onTrust: () => void; onCancel: () => void }

/** Nothing secret has been sent yet, so a stranger's machine in the middle can still be avoided here. */
export function FingerprintStep({ host, fingerprint, onTrust, onCancel }: FingerprintStepProps) {
  const styles = useThemedStyles(createStyles);
  return (
    <Inset>
      <Text style={styles.title} accessibilityRole="header">Is this your server?</Text>
      <Text style={styles.text}>{host} identifies itself with this fingerprint. If your provider shows one for your server, check that they match.</Text>
      <View style={styles.box}><Text style={styles.code} selectable>{fingerprint}</Text></View>
      <Button label="Trust and continue" variant="primary" onPress={onTrust} />
      <Button label="Cancel" variant="ghost" onPress={onCancel} />
    </Inset>
  );
}

const createStyles = (theme: Theme) => ({
  title: { ...type.headline, color: theme.colors.text },
  text: { ...type.callout, color: theme.colors.textMuted },
  box: { padding: spacing.lg, borderRadius: radii.md, backgroundColor: theme.colors.fill, marginVertical: spacing.sm },
  code: { ...type.subheadline, fontFamily: monospaceFont, color: theme.colors.text }
});
