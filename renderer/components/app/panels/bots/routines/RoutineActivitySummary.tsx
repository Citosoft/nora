import { Activity } from "lucide-react";
import { routineActivityPhrases } from "@/components/app/logic/routineListText";
import type { RoutineActivitySummaryProps } from "@/components/app/types/botRoutines.types";

/** One line of how the bot's routines have been running lately. */
export function RoutineActivitySummary({ stats }: RoutineActivitySummaryProps) {
  return <p className="flex items-start gap-2 text-xs text-muted-foreground">
    <Activity className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
    <span>{routineActivityPhrases(stats).join(" · ")}</span>
  </p>;
}
