import { ChevronRight } from "lucide-react";
import type { BotListHeadingProps } from "@/components/app/types/botList.types";

/** A section's heading, which folds it away where that is offered. */
export function BotListHeading({ label, count, folded = false, onFold, icon, status, children }: BotListHeadingProps) {
  const title = <>{icon}<span className="min-w-0 truncate">{label}</span>{status && <span className="shrink-0 font-normal opacity-80">· {status}</span>}</>;
  return <div className="flex h-7 items-center gap-1 px-2 text-[10px] font-medium text-muted-foreground">
    <h3 className="flex min-w-0 flex-1 items-center">
      {onFold ? <button type="button" aria-expanded={!folded} onClick={onFold}
        className="flex min-w-0 items-center gap-1.5 rounded py-1 text-left hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
        <ChevronRight aria-hidden="true" className={`size-3 shrink-0 transition-transform ${folded ? "" : "rotate-90"}`} />{title}</button>
        : <span className="flex min-w-0 items-center gap-1.5">{title}</span>}
    </h3>
    {children}
    {count !== undefined && <span className="text-[9px] tabular-nums">{count}</span>}
  </div>;
}
