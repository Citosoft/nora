import { Image, Text, View } from "react-native";
import { NORA_IOS_APP_URL } from "@shared/remote-access/constants";
import type { Theme } from "@/types/theme.types";
import { brandImages } from "@/config/brandImages";
import { radii, spacing, type } from "@/theme/tokens";
import { useTheme } from "@/hooks/useTheme";
import { useThemedStyles } from "@/hooks/useThemedStyles";
import { openExternalUrl } from "@/platform/openExternalUrl";
import { BarIconButton } from "@/components/common/BarIconButton";
import { Button } from "@/components/common/Button";
import { Icon } from "@/components/common/Icon";

export function IosAppBanner({ onDismiss }: { onDismiss: () => void }) {
  const styles = useThemedStyles(createStyles);
  const { colors } = useTheme();
  return (
    <View style={styles.row}>
      <Image source={brandImages.appIcon} style={styles.icon} accessibilityIgnoresInvertColors />
      <View style={styles.text}>
        <Text style={styles.title} numberOfLines={1}>Nora for iPhone</Text>
        <Text style={styles.message} numberOfLines={1}>Public beta on TestFlight</Text>
      </View>
      <Button label="Get the app" variant="primary" compact accessibilityHint="Opens TestFlight" onPress={() => void openExternalUrl(NORA_IOS_APP_URL)} />
      <BarIconButton plain label="Close the app banner" onPress={onDismiss}>
        <Icon name="close" size={20} color={colors.textMuted} />
      </BarIconButton>
    </View>
  );
}

const createStyles = (theme: Theme) => ({
  row: { flexDirection: "row" as const, alignItems: "center" as const, gap: spacing.sm, paddingVertical: spacing.xs },
  icon: { width: 36, height: 36, borderRadius: radii.sm },
  text: { flex: 1, minWidth: 0 },
  title: { ...type.subheadline, fontWeight: "600" as const, color: theme.colors.text },
  message: { ...type.footnote, color: theme.colors.textMuted }
});
