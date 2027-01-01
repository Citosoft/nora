import { ActivityIndicator, Pressable, StyleSheet, Text } from "react-native";
import type { IconName } from "@/types/icon.types";
import { radii, spacing, type } from "@/theme/tokens";
import { useTheme } from "@/hooks/useTheme";
import { GlassButton } from "./GlassButton";
import { Icon } from "./Icon";

/** iOS button styles: tinted glass (primary), clear glass (secondary), borderless text (ghost) and destructive (danger). Without Liquid Glass they are filled. */
export type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";

interface ButtonProps {
  label: string;
  onPress: () => void;
  variant?: ButtonVariant;
  icon?: IconName;
  disabled?: boolean;
  busy?: boolean;
  compact?: boolean;
  accessibilityHint?: string;
  /** Overrides the spoken label when the visible label needs context (e.g. "Rename Studio Mac"). */
  accessibilityLabel?: string;
}

export function Button({ label, onPress, variant = "secondary", icon, disabled = false, busy = false, compact = false, accessibilityHint, accessibilityLabel }: ButtonProps) {
  const { colors } = useTheme();
  const inactive = disabled || busy;
  const foreground = { primary: colors.accentText, secondary: colors.text, ghost: colors.accent, danger: colors.danger }[variant];
  const content = (
    <>
      {busy ? <ActivityIndicator size="small" color={foreground} style={compact && styles.overlay} /> : icon ? <Icon name={icon} size={compact ? 16 : 19} color={foreground} /> : null}
      <Text style={[compact ? styles.compactLabel : styles.label, { color: foreground }, compact && busy && styles.hidden]} numberOfLines={1}>{label}</Text>
    </>
  );
  const size = compact ? styles.compact : styles.regular;
  const spoken = accessibilityLabel ?? label;
  if (variant !== "ghost") {
    return (
      <GlassButton label={spoken} hint={accessibilityHint} state={{ busy }} disabled={inactive} onPress={onPress} style={size}
        tint={variant === "primary" ? colors.accent : undefined} fill={variant === "danger" ? colors.dangerFill : colors.fill}>
        {content}
      </GlassButton>
    );
  }
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={spoken} accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: inactive, busy }} disabled={inactive} onPress={onPress}
      style={({ pressed }) => [styles.ghost, size, inactive && styles.inactive, pressed && styles.pressed]}>
      {content}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  ghost: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: spacing.xs + 2, borderRadius: radii.pill },
  regular: { minHeight: 50, paddingHorizontal: spacing.xl },
  compact: { minHeight: 34, paddingHorizontal: spacing.md + 2 },
  // A small button keeps its width while busy, so nothing beside it moves.
  overlay: { position: "absolute" },
  hidden: { opacity: 0 },
  inactive: { opacity: 0.4 },
  pressed: { opacity: 0.7 },
  label: type.headline,
  compactLabel: { ...type.subheadline, fontWeight: "600" }
});
