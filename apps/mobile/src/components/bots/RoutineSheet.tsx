import { Text, View } from "react-native";
import type { RoutineSheetProps } from "@/types/botProfile.types";
import type { Theme } from "@/types/theme.types";
import { layout, spacing, type } from "@/theme/tokens";
import { presentRoutine } from "@/state/botProfile";
import { useNow } from "@/hooks/useNow";
import { useThemedStyles } from "@/hooks/useThemedStyles";
import { Banner } from "@/components/common/Banner";
import { BottomSheet } from "@/components/common/BottomSheet";
import { Button } from "@/components/common/Button";
import { ListRow } from "@/components/common/ListRow";
import { ListSection } from "@/components/common/ListSection";

/** One routine: what it asks the bot to do, when it runs, a switch to pause it and a button to run it now. */
export function RoutineSheet({ routine, visible, saving, error, onAction, onClose }: RoutineSheetProps) {
  const styles = useThemedStyles(createStyles);
  const now = useNow();
  if (!routine) return null;
  const { nextRun, lastRun, notice } = presentRoutine(routine, now);
  const running = routine.current !== null;
  return (
    <BottomSheet visible={visible} title={routine.name} onClose={onClose}>
      <Text style={styles.instruction} selectable>{routine.instruction}</Text>
      {error ? <Banner tone="danger" title="That didn’t work" message={error} /> : null}
      {notice ? <Banner tone="attention" title="Paused by Nora" message={notice} /> : null}
      <View style={styles.facts}><ListSection separatorInset={layout.rowIconInset}>
        <ListRow title={routine.when} icon="repeat-outline" switchedOn={routine.active} disabled={saving} accessibilityLabel={`Run ${routine.when}`}
          onPress={() => onAction(routine.active ? "pause" : "resume")} />
        <ListRow title="Next run" value={nextRun} icon="time-outline" />
        <ListRow title={lastRun.label} value={lastRun.at} icon={!routine.lastRun || routine.lastRun.status === "succeeded" ? "checkmark-done-outline" : "alert-circle-outline"} />
      </ListSection></View>
      <Button label={routine.current === "needs-attention" ? "Waiting for you" : running ? "Running…" : "Run now"} variant="primary" icon="play" disabled={running || saving} onPress={() => onAction("run")} />
    </BottomSheet>
  );
}

const createStyles = (theme: Theme) => ({
  instruction: { ...type.callout, color: theme.colors.textMuted, paddingHorizontal: spacing.xs },
  /** The section brings its own side margin, which the sheet already has. */
  facts: { marginHorizontal: -layout.gutter }
});
