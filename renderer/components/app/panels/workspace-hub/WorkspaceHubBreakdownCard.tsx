import { getAuthorInitials } from "@/components/app/logic/forge-items/detail";
import { WorkspaceHomeHeading } from "@/components/app/panels/workspace-home/WorkspaceHomeHeading";
import type { WorkspaceHubBreakdownCardProps } from "@/components/app/types/workspace-hub/hub.types";
import { cn } from "@/lib/utils";

/** Right-rail ranked list with a hairline proportional track under each entry. */
export function WorkspaceHubBreakdownCard({
  id,
  title,
  entries,
  showInitials = false,
  mono
}: WorkspaceHubBreakdownCardProps) {
  if (!entries.length) return null;

  const useMono = mono ?? !showInitials;
  const maxCount = Math.max(...entries.map((entry) => entry.count), 1);

  return (
    <section aria-labelledby={`hub-breakdown-${id}`}>
      <WorkspaceHomeHeading id={`hub-breakdown-${id}`} count={entries.length}>
        {title}
      </WorkspaceHomeHeading>
      <ul className="space-y-2.5">
        {entries.map((entry) => (
          <li key={entry.key} className="space-y-1.5">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="flex min-w-0 items-center gap-2">
                {showInitials && (
                  <span
                    aria-hidden="true"
                    className="grid size-4 shrink-0 place-items-center rounded-[3px] bg-muted text-[8px] font-semibold text-muted-foreground"
                  >
                    {getAuthorInitials(entry.label)}
                  </span>
                )}
                <span className={cn("truncate text-foreground/90", useMono && "font-mono text-[11px]")}>
                  {entry.label}
                </span>
              </span>
              <span className="shrink-0 text-[11px] tabular-nums text-muted-foreground">{entry.count}</span>
            </div>
            <div aria-hidden="true" className="h-px bg-border/60">
              <div
                className="h-px bg-foreground/35"
                style={{ width: `${Math.max(6, Math.round((entry.count / maxCount) * 100))}%` }}
              />
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
