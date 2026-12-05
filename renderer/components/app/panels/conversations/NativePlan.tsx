import { memo } from "react";
import { CheckCircle2, Circle, ListTodo, LoaderCircle } from "lucide-react";
import { cn } from "@/lib/utils";
import type { NativePlanProps } from "@/components/app/types/nativePanels.types";

const stepIcon = {
  pending: Circle,
  running: LoaderCircle,
  completed: CheckCircle2,
} as const;

export const NativePlan = memo(function NativePlan({ item }: NativePlanProps) {
  const done = item.steps.filter((step) => step.state === "completed").length;
  return (
    <div className="space-y-2 text-sm" aria-label={`Plan, ${done} of ${item.steps.length} steps done`}>
      <div className="flex items-center gap-2 text-muted-foreground">
        <ListTodo className="size-3.5 shrink-0" aria-hidden="true" />
        <span className="font-medium text-foreground">Plan</span>
        <span className="text-xs">{done} of {item.steps.length}</span>
      </div>
      <ol className="space-y-1.5">
        {item.steps.map((step, index) => {
          const Icon = stepIcon[step.state];
          const running = step.state === "running";
          return (
            <li key={index} className="flex min-w-0 items-start gap-2" aria-label={`${step.state}: ${step.text}`}>
              <span className={cn("mt-0.5 shrink-0", running && "motion-safe:animate-spin", step.state === "completed" ? "text-emerald-600 dark:text-emerald-400" : running ? "text-foreground" : "text-muted-foreground/70")} aria-hidden="true">
                <Icon className="size-3.5" />
              </span>
              <span className={cn("min-w-0 flex-1", running && "text-shimmer", step.state === "completed" && "text-muted-foreground line-through")}>{step.text}</span>
            </li>
          );
        })}
      </ol>
    </div>
  );
});
