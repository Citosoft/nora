import { useBotRoutines } from "@/components/app/hooks/useBotRoutines";
import { useRemoteHost } from "@/components/app/hooks/useRemoteHost";
import { routineWorkspaces } from "@/components/app/logic/routines/computers";
import { RoutineEditorDialog } from "@/components/app/panels/bots/routines/RoutineEditorDialog";
import type { CalendarRoutineEditorProps } from "@/components/app/types/routineCalendar.types";

/** The routine editor opened from the calendar, saving through the routine's bot like the bot's own Routines section. */
export function CalendarRoutineEditor({ bot, routine, workspaces, onClose }: CalendarRoutineEditorProps) {
  const routines = useBotRoutines(bot.id);
  const remote = useRemoteHost();
  return <RoutineEditorDialog bot={bot} routine={routine} workspaces={routineWorkspaces(bot, workspaces, remote !== null, routine.workspaceId)} defaultWorkspaceId={routine.workspaceId} routines={routines.routines}
    busy={routines.busy} error={routines.error} onClose={onClose} onSave={(input) => routines.update(routine.id, input)} />;
}
