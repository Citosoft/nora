import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import type { ApprovalDetails } from "@shared/types/conversation/contracts.types";
import type { Theme } from "@/types/theme.types";
import { monospaceFont, radii, spacing, type } from "@/theme/tokens";
import { approvalFields } from "@/state/approvalOptions";
import { useThemedStyles } from "@/hooks/useThemedStyles";

/** The command (or file, or target) up front, exactly as the runtime described it; everything else expands underneath. */
export function ApprovalDetailsView({ details }: { details: ApprovalDetails }) {
  const styles = useThemedStyles(createStyles);
  const [open, setOpen] = useState(false);
  const { main, more, long } = approvalFields(details);
  return (
    <View style={styles.box}>
      {details.reason ? <Text style={styles.text} numberOfLines={open ? undefined : 3}>{details.reason}</Text> : null}
      {main ? <Text style={styles.code} selectable accessibilityLabel={`${main.label}: ${main.value}`} numberOfLines={open ? undefined : 4}>{main.value}</Text> : null}
      {open ? more.map((field) => (
        <View key={field.label} style={styles.field}>
          <Text style={styles.label}>{field.label}</Text>
          <Text style={styles.code} selectable>{field.value}</Text>
        </View>
      )) : null}
      {more.length || long ? (
        <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={() => setOpen((value) => !value)} hitSlop={10}
          style={({ pressed }) => [styles.toggle, pressed && styles.pressed]}>
          <Text style={styles.toggleText}>{open ? "Hide details" : long ? "Show everything" : "Show details"}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const createStyles = (theme: Theme) => ({
  box: { gap: spacing.sm + 2 },
  field: { gap: spacing.xs },
  label: { ...type.footnote, fontWeight: "600" as const, color: theme.colors.textMuted },
  text: { ...type.subheadline, color: theme.colors.text },
  code: { ...type.code, fontFamily: monospaceFont, color: theme.colors.text, backgroundColor: theme.colors.codeBackground,
    paddingHorizontal: spacing.lg, paddingVertical: spacing.md, borderRadius: radii.sm, overflow: "hidden" as const },
  toggle: { alignSelf: "flex-start" as const },
  pressed: { opacity: 0.6 },
  toggleText: { ...type.footnote, fontWeight: "600" as const, color: theme.colors.textMuted }
});
