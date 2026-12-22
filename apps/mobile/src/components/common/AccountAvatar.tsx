import { Image, Text, View } from "react-native";
import type { Theme } from "@/types/theme.types";
import { type } from "@/theme/tokens";
import { useThemedStyles } from "@/hooks/useThemedStyles";

interface AccountAvatarProps {
  imageUrl: string | null;
  name: string;
  size: number;
  /** Grey initials, for a corner where they shouldn't compete with the content. */
  quiet?: boolean;
}

/** The signed-in person's photo, or their initials on the accent colour; the same in Settings and the sidebar. */
export function AccountAvatar({ imageUrl, name, size, quiet = false }: AccountAvatarProps) {
  const styles = useThemedStyles(createStyles);
  const frame = { width: size, height: size, borderRadius: size / 2 };
  if (imageUrl) return <Image source={{ uri: imageUrl }} style={frame} accessibilityIgnoresInvertColors accessible={false} />;
  return (
    <View style={[styles.fallback, quiet && styles.quiet, frame]} accessible={false}>
      <Text style={[size >= 48 ? styles.large : styles.small, quiet && styles.quietText]}>{initialsOf(name)}</Text>
    </View>
  );
}

function initialsOf(name: string): string {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((word) => word[0]?.toUpperCase() ?? "").join("") || "N";
}

const createStyles = (theme: Theme) => ({
  fallback: { backgroundColor: theme.colors.accent, alignItems: "center" as const, justifyContent: "center" as const },
  quiet: { backgroundColor: theme.colors.fill },
  quietText: { color: theme.colors.textMuted },
  large: { ...type.title3, color: theme.colors.accentText },
  small: { ...type.subheadline, fontWeight: "600" as const, color: theme.colors.accentText }
});
