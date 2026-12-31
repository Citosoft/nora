import { cn } from "@/lib/utils";
import type { MenuFilterTabsProps } from "@/components/app/types/menuFilter.types";

/** Category filters above a composer menu. The composer keeps focus and moves between them with the left and right arrows. */
export function MenuFilterTabs<Id extends string>({ label, filters, selected, onSelect }: MenuFilterTabsProps<Id>) {
  const current = filters.find((filter) => filter.id === selected);
  return <>
    <div role="tablist" aria-label={label} className="flex flex-wrap items-center gap-1">
      {filters.map((filter) => <button key={filter.id} type="button" role="tab" tabIndex={-1} aria-selected={filter.id === selected}
        onMouseDown={(event) => event.preventDefault()} onClick={() => onSelect(filter.id)}
        className={cn("inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium transition-colors",
          filter.id === selected ? "bg-foreground/15 text-foreground" : "text-muted-foreground hover:bg-foreground/10 hover:text-foreground",
          !filter.count && filter.id !== selected && "opacity-50")}>
        <span>{filter.label}</span><span className="text-[10px] opacity-70">{filter.count}</span>
      </button>)}
    </div>
    <span role="status" className="sr-only">{current ? `${current.label}, ${current.count}` : ""}</span>
  </>;
}
