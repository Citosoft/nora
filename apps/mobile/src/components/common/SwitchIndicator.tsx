import { Switch } from "react-native";
import type { SwitchIndicatorProps } from "@/types/listUi.types";
import { useTheme } from "@/hooks/useTheme";

/** The platform's own switch. Its row is the accessible control, so the switch itself stays out of the accessibility tree. */
export function SwitchIndicator({ on, disabled = false, onToggle }: SwitchIndicatorProps) {
  const { colors } = useTheme();
  return <Switch value={on} disabled={disabled} onValueChange={onToggle} trackColor={{ true: colors.tones.success.solid, false: colors.pressed }} thumbColor="#FFFFFF"
    ios_backgroundColor={colors.pressed} accessible={false} importantForAccessibility="no-hide-descendants" />;
}
