import { useState } from "react";
import { Pressable, Text } from "react-native";
import type { ProviderPickerProps } from "@/types/providerPicker.types";
import type { Theme } from "@/types/theme.types";
import { radii, spacing, type } from "@/theme/tokens";
import { providerSelection } from "@/state/providerPicker";
import { useThemedStyles } from "@/hooks/useThemedStyles";
import { useTheme } from "@/hooks/useTheme";
import { Icon } from "@/components/common/Icon";
import { ProviderIcon } from "@/components/common/ProviderIcon";
import { ModelSheet } from "./ModelSheet";

/** The composer's model chip. Reasoning and permissions live in its sheet, but full access always shows on the chip itself. */
export function ProviderPicker(props: ProviderPickerProps) {
  const { providers, value, disabled = false, problem } = props;
  const styles = useThemedStyles(createStyles);
  const { colors } = useTheme();
  const [open, setOpen] = useState(false);
  const { model, policy } = providerSelection(providers, value);
  const name = model?.name ?? value?.model ?? "Choose model";
  const fullAccess = policy?.posture === "full";
  return <>
    <Pressable accessibilityRole="button" accessibilityLabel={`Model: ${name}${policy ? `, ${policy.label}` : ""}`} accessibilityHint="Choose the model, reasoning and permissions"
      accessibilityState={{ disabled, expanded: open }} disabled={disabled} onPress={() => setOpen(true)}
      style={({ pressed }) => [styles.chip, pressed && styles.pressed, disabled && styles.disabled]}>
      {problem ? <Icon name="alert-circle-outline" size={18} color={colors.tones.attention.solid} />
        : value ? <ProviderIcon kind={value.kind} size={18} /> : <Icon name="cube-outline" size={18} color={colors.textMuted} />}
      <Text style={styles.label} numberOfLines={1}>{name}</Text>
      {fullAccess ? <>
        <Icon name="warning-outline" size={15} color={colors.tones.attention.solid} />
        <Text style={styles.warning} numberOfLines={1}>{policy.label}</Text>
      </> : null}
    </Pressable>
    <ModelSheet {...props} visible={open && !disabled} onClose={() => setOpen(false)} />
  </>;
}

const createStyles = (theme: Theme) => ({
  chip: { flexShrink: 1, minWidth: 0, minHeight: 44, flexDirection: "row" as const, alignItems: "center" as const, gap: spacing.xs + 2, paddingHorizontal: spacing.sm, borderRadius: radii.pill },
  label: { ...type.subheadline, fontWeight: "500" as const, color: theme.colors.textMuted, flexShrink: 1 },
  warning: { ...type.footnote, fontWeight: "600" as const, color: theme.colors.tones.attention.text, flexShrink: 0 },
  pressed: { opacity: 0.6 },
  disabled: { opacity: 0.5 }
});
