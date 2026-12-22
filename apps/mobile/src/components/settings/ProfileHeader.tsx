import { Text, View } from "react-native";
import type { Theme } from "@/types/theme.types";
import { layout, spacing, type } from "@/theme/tokens";
import { useAppAccount } from "@/hooks/useAppAccount";
import { useThemedStyles } from "@/hooks/useThemedStyles";
import { AccountAvatar } from "@/components/common/AccountAvatar";

/** Who is signed in, centred at the top of Settings. */
export function ProfileHeader() {
  const { user } = useAppAccount();
  const styles = useThemedStyles(createStyles);
  const email = user?.email ?? null;
  const name = user?.fullName || email || "Signed in";
  return (
    <View style={styles.header}>
      <AccountAvatar imageUrl={user?.imageUrl ?? null} name={name} size={80} />
      <View style={styles.texts}>
        <Text style={styles.name} accessibilityRole="header" numberOfLines={2}>{name}</Text>
        {email && email !== name ? <Text style={styles.email} numberOfLines={1}>{email}</Text> : null}
      </View>
    </View>
  );
}

const createStyles = (theme: Theme) => ({
  header: { alignItems: "center" as const, gap: spacing.md, paddingHorizontal: layout.gutter, paddingBottom: spacing.sm },
  texts: { alignItems: "center" as const, gap: spacing.xxs },
  name: { ...type.title2, color: theme.colors.text, textAlign: "center" as const },
  email: { ...type.subheadline, color: theme.colors.textMuted }
});
