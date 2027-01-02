import { ActivityIndicator, Text, View } from "react-native";
import type { ManualInstall } from "@/types/addServer.types";
import type { Theme } from "@/types/theme.types";
import { spacing, type } from "@/theme/tokens";
import { useTheme } from "@/hooks/useTheme";
import { useThemedStyles } from "@/hooks/useThemedStyles";
import { CopyField } from "@/components/common/CopyField";
import { Inset } from "@/components/common/Inset";

/** What to do in a terminal on the server. The app notices by itself once it has been done. */
export function ManualInstallSteps({ manual: { command, code } }: { manual: ManualInstall }) {
  const styles = useThemedStyles(createStyles);
  const { colors } = useTheme();
  return (
    <Inset>
      <Text style={styles.text}>1. Open a terminal on the server and run this command.</Text>
      <CopyField label="Command" text={command} />
      <Text style={styles.text}>2. Paste this code when it asks. It works once, for 30 minutes.</Text>
      <CopyField label="Code" text={code} />
      <View style={styles.waiting} accessibilityLiveRegion="polite"><ActivityIndicator color={colors.textMuted} /><Text style={styles.muted}>Waiting for the server…</Text></View>
    </Inset>
  );
}

const createStyles = (theme: Theme) => ({
  text: { ...type.callout, color: theme.colors.text, marginTop: spacing.sm },
  waiting: { flexDirection: "row" as const, alignItems: "center" as const, justifyContent: "center" as const, gap: spacing.sm, paddingTop: spacing.lg },
  muted: { ...type.callout, color: theme.colors.textMuted }
});
