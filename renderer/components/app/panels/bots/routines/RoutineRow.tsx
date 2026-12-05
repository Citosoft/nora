import { AlertTriangle, Pause, Pencil, Play, Trash2, Zap } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ROUTINE_RUN_STATUS_LABELS } from "@/components/app/constants/routineLabels";
import { routineNextRunText } from "@/components/app/logic/routineListText";
import type { RoutineRowProps } from "@/components/app/types/botRoutines.types";

/** One routine: when it runs, where it works, when it runs next and how the last run went, with its controls. */
export function RoutineRow({ routine, when, lastRun, workspaceName, disabled, onEdit, onToggle, onRunNow, onRemove }: RoutineRowProps) {
  const next = routineNextRunText(routine);
  return <li className="space-y-1.5 px-3 py-2.5">
    <div className="flex items-start gap-2">
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium">{routine.name}</p>
        <p className="text-xs text-muted-foreground">{when} · {workspaceName}</p>
      </div>
      <div className="flex shrink-0 gap-0.5">
        <Button type="button" variant="ghost" size="icon" className="size-7" disabled={disabled} aria-label={`Run ${routine.name} now`} title="Run now" onClick={onRunNow}>
          <Zap className="size-3.5" aria-hidden="true" /></Button>
        <Button type="button" variant="ghost" size="icon" className="size-7" disabled={disabled} aria-label={`${routine.active ? "Pause" : "Resume"} ${routine.name}`}
          title={routine.active ? "Pause" : "Resume"} onClick={onToggle}>
          {routine.active ? <Pause className="size-3.5" aria-hidden="true" /> : <Play className="size-3.5" aria-hidden="true" />}</Button>
        <Button type="button" variant="ghost" size="icon" className="size-7" disabled={disabled} aria-label={`Edit ${routine.name}`} title="Edit" onClick={onEdit}>
          <Pencil className="size-3.5" aria-hidden="true" /></Button>
        <Button type="button" variant="ghost" size="icon" className="size-7 text-destructive hover:text-destructive" disabled={disabled}
          aria-label={`Delete ${routine.name}`} title="Delete" onClick={onRemove}><Trash2 className="size-3.5" aria-hidden="true" /></Button>
      </div>
    </div>
    {!routine.active && routine.autoPausedReason && <p className="flex items-start gap-1.5 rounded-md bg-amber-500/10 px-2 py-1 text-xs text-amber-700 dark:text-amber-400">
      <AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
      <span>{routine.autoPausedReason}</span></p>}
    <p className="text-xs text-muted-foreground">{next}{lastRun ? ` · Last run: ${ROUTINE_RUN_STATUS_LABELS[lastRun.status]}` : ""}</p>
  </li>;
}
