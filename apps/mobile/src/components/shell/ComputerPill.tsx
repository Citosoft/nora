import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import type { ComputerPillProps } from "@/types/computerMenu.types";
import type { StatusTone } from "@/types/conversationState.types";
import type { Theme } from "@/types/theme.types";
import { radii, spacing, type } from "@/theme/tokens";
import { useRuntimeSession } from "@/hooks/useRuntimeSession";
import { connectionTone } from "@/state/connectionHealth";
import { useTheme } from "@/hooks/useTheme";
import { useThemedStyles } from "@/hooks/useThemedStyles";
import { Icon } from "@/components/common/Icon";
import { StatusDot } from "@/components/common/StatusDot";
import { ComputerMenu } from "./ComputerMenu";

/** The top bar's capsule naming where a chat runs: the workspace, when there is one to choose, over the computer. Tapping it changes either. */
export function ComputerPill({ runtimeId, workspace }: ComputerPillProps) {
  const styles = useThemedStyles(createStyles);
  const { colors } = useTheme();
  const lookup = useRuntimeSession(runtimeId);
  const [open, setOpen] = useState(false);
  const name = lookup.status === "ready" ? lookup.name : "Nora";
  const project = workspace?.selected?.name ?? null;
  const tone: StatusTone = lookup.status === "ready" ? connectionTone(lookup.snapshot) : "neutral";
  return (
    <>
      <Pressable accessibilityRole="button" accessibilityLabel={project ? `Workspace: ${project}, on ${name}. Change where this chat runs` : `Computer: ${name}. Switch computer`} accessibilityState={{ expanded: open }}
        onPress={() => setOpen((value) => !value)} style={({ pressed }) => [styles.pill, pressed && styles.pressed]}>
        <View style={styles.texts}>
          {project ? <Text style={styles.label} numberOfLines={1}>{project}</Text> : null}
          <View style={styles.computer}>
            <StatusDot tone={tone} size={project ? 6 : 8} />
            <Text style={project ? styles.detail : styles.label} numberOfLines={1}>{name}</Text>
          </View>
        </View>
        <Icon name={open ? "chevron-up" : "chevron-down"} size={15} color={colors.textMuted} />
      </Pressable>
      <ComputerMenu currentRuntimeId={runtimeId} workspace={workspace} visible={open} onClose={() => setOpen(false)} />
    </>
  );
}

const createStyles = (theme: Theme) => ({
  pill: { height: 44, maxWidth: "100%" as const, flexDirection: "row" as const, alignItems: "center" as const, gap: spacing.sm, paddingHorizontal: spacing.lg + 2,
    borderRadius: radii.pill, backgroundColor: theme.scheme === "dark" ? theme.colors.composer : theme.colors.fill },
  pressed: { opacity: 0.6 },
  texts: { flexShrink: 1, minWidth: 0, alignItems: "center" as const },
  computer: { maxWidth: "100%" as const, flexDirection: "row" as const, alignItems: "center" as const, gap: spacing.xs + 2 },
  detail: { ...type.caption, color: theme.colors.textMuted, flexShrink: 1 },
  label: { ...type.headline, lineHeight: 20, color: theme.colors.text, flexShrink: 1 }
});
