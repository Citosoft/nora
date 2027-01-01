import { useState } from "react";
import { Pressable, View } from "react-native";
import { router } from "expo-router";
import type { RuntimeDirectoryEntry } from "@shared/types/remote-access/directory.types";
import type { MenuContent } from "@/types/listUi.types";
import type { Theme } from "@/types/theme.types";
import { spacing } from "@/theme/tokens";
import { routes } from "@/navigation/routes";
import { describeReachability } from "@shared/remote-access/client/probeRuntime";
import { relativeTime } from "@/state/relativeTime";
import { useRuntimeReachability } from "@/hooks/useRuntimeReachability";
import { useTheme } from "@/hooks/useTheme";
import { useThemedStyles } from "@/hooks/useThemedStyles";
import { ActionSheet } from "@/components/common/ActionSheet";
import { BarIconButton } from "@/components/common/BarIconButton";
import { Icon } from "@/components/common/Icon";
import { OptionsMenu } from "@/components/common/OptionsMenu";
import { ComputerSummary } from "./ComputerSummary";

interface RuntimeRowProps {
  runtime: RuntimeDirectoryEntry;
  lastConnected: string | null;
  isDefault: boolean;
  now: Date;
  onRename: () => void;
  onRemove: () => void;
}

/** One linked computer: tap to open its chats, "…" (or long press) for check, rename and remove. */
export function RuntimeRow({ runtime, lastConnected, isDefault, now, onRename, onRemove }: RuntimeRowProps) {
  const styles = useThemedStyles(createStyles);
  const { colors } = useTheme();
  const { reachability, recheck } = useRuntimeReachability(runtime);
  const [held, setHeld] = useState(false);
  const seen = lastConnected ? `Last connected ${relativeTime(lastConnected, now)}` : "Not connected from this device yet";
  const open = (): void => router.push(routes.runtime(runtime.installationId));
  const menu: MenuContent = {
    title: runtime.name, message: seen,
    options: [
      { label: "Open", icon: "open-outline", onPress: open },
      { label: "Check connection", icon: "refresh", onPress: recheck },
      { label: "Rename", icon: "pencil-outline", onPress: onRename },
      { label: "Remove from account", icon: "trash-outline", destructive: true, onPress: onRemove }
    ]
  };
  return (
    <View style={styles.row}>
      <Pressable accessibilityRole="button" accessibilityLabel={`${runtime.name}${isDefault ? ", default" : ""}, ${describeReachability(reachability)}. ${seen}`}
        accessibilityHint="Opens this computer" onPress={open} onLongPress={() => setHeld(true)}
        style={({ pressed }) => [styles.main, pressed && styles.pressed]}>
        <ComputerSummary runtime={runtime} reachability={reachability} detail={lastConnected ? `Seen ${relativeTime(lastConnected, now)}` : null}
          badge={isDefault ? "Default" : null} />
      </Pressable>
      <OptionsMenu label={`More for ${runtime.name}`} {...menu}>
        {(openMenu) => (
          <BarIconButton plain label={`More for ${runtime.name}`} onPress={openMenu}>
            <Icon name="ellipsis-horizontal" size={22} color={colors.textMuted} />
          </BarIconButton>
        )}
      </OptionsMenu>
      <ActionSheet visible={held} {...menu} onClose={() => setHeld(false)} />
    </View>
  );
}

const createStyles = (theme: Theme) => ({
  row: { flexDirection: "row" as const, alignItems: "center" as const, paddingRight: spacing.sm },
  main: { flex: 1, minWidth: 0, minHeight: 64, flexDirection: "row" as const, alignItems: "center" as const, gap: spacing.md + 2, paddingLeft: spacing.xl, paddingVertical: spacing.sm },
  pressed: { backgroundColor: theme.colors.pressed }
});
