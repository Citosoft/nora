import type { WorkspaceHubStatGridProps } from "@/components/app/types/workspace-hub/hub.types";
import { cn } from "@/lib/utils";

/** One hairline-divided metric strip: numbers carry the weight, colour is reserved for items needing attention. */
export function WorkspaceHubStatGrid({ stats }: WorkspaceHubStatGridProps) {
  return (
    <dl className="grid grid-cols-2 overflow-hidden rounded-xl border border-border/60 sm:grid-cols-4">
      {stats.map((stat, index) => {
        const attention = stat.tone === "attention" && stat.value > 0;
        return (
          <div
            key={stat.id}
            className={cn(
              "flex flex-col gap-1 px-5 py-4",
              index % 2 === 1 && "border-l border-border/60",
              index >= 2 && "border-t border-border/60 sm:border-t-0",
              index === 2 && "sm:border-l"
            )}
          >
            <dt className="flex items-center gap-1.5 text-xs text-muted-foreground">
              {attention && <span aria-hidden="true" className="size-1.5 rounded-[1px] bg-amber-500" />}
              <span className="truncate">{stat.label}</span>
            </dt>
            <dd className={cn(
              "text-[1.625rem] font-semibold leading-none tabular-nums tracking-tight",
              stat.value === 0 ? "text-muted-foreground/60" : "text-foreground"
            )}>
              {stat.value}
            </dd>
            <dd className="truncate text-[11px] text-muted-foreground/80">{stat.hint}</dd>
          </div>
        );
      })}
    </dl>
  );
}
