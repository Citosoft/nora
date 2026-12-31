import { Fragment } from "react";
import { menuItemClass, menuLabelClass, menuSurfaceClass } from "@/components/ui/menu-styles";
import { cn } from "@/lib/utils";
import { mentionKind, mentionKindLabel } from "@/components/app/logic/mentionFilters";
import { MenuFilterTabs } from "@/components/app/shared/MenuFilterTabs";
import type { ComposerSuggestionListProps, ComposerSuggestionOption } from "@/components/app/types/composerInput.types";

const KEY_HINTS = [["← →", "Filter"], ["↑ ↓", "Move"], ["↵", "Insert"], ["Esc", "Close"]] as const;

/** Only issues have no kind: they show a short number first, and their title fills the row. */
const isIssue = (option: ComposerSuggestionOption): boolean => !option.kind && !!option.insertText;

/** Suggestions for the composer token being typed; the composer keeps focus and drives the filter and the active option. */
export function ComposerSuggestionList({ id, label, message, loading, onRetry, options, activeIndex, filters, filter, grouped, onFilter, onPick, onHover }: ComposerSuggestionListProps) {
  const headingAt = (index: number): string | null => {
    if (!grouped) return null;
    const kind = mentionKind(options[index]);
    return index === 0 || mentionKind(options[index - 1]) !== kind ? mentionKindLabel(kind) : null;
  };
  return <div className={cn("absolute bottom-full left-0 z-20 mb-2 flex max-h-80 w-[min(28rem,100%)] flex-col overflow-hidden", menuSurfaceClass, "p-0")}>
    {filters.length > 0 && <div className="shrink-0 border-b border-border/60 p-1.5"><MenuFilterTabs label="Filter suggestions" filters={filters} selected={filter} onSelect={onFilter} /></div>}
    <ul id={id} role="listbox" aria-label={label} className="min-h-0 flex-1 overflow-y-auto p-1">
      {!options.length && <li role="presentation" className="px-2 py-2.5 text-[12px] text-muted-foreground"><span role={loading ? "status" : undefined}>{message || "No matches"}</span>{onRetry && <button type="button" className="ml-2 rounded underline focus-visible:ring-2 focus-visible:ring-ring" onMouseDown={(event) => event.preventDefault()} onClick={onRetry}>Retry</button>}</li>}
      {options.map((option, index) => {
        const heading = headingAt(index);
        return <Fragment key={option.id}>
          {heading && <li role="presentation" className={menuLabelClass}>{heading}</li>}
          <li id={`${id}-${index}`} role="option" aria-selected={index === activeIndex}
            onMouseDown={(event) => event.preventDefault()} onMouseEnter={() => onHover(index)} onClick={() => onPick(option)}
            ref={(element) => { if (index === activeIndex) element?.scrollIntoView({ block: "nearest" }); }}
            // The composer keeps focus, so the active option is highlighted from state rather than :hover or :focus.
            className={cn(menuItemClass, "scroll-my-1 hover:bg-transparent", index === activeIndex && "bg-accent/70 hover:bg-accent/70 [&>svg]:text-popover-foreground")}>
            {option.icon}<span className={isIssue(option) ? "shrink-0 font-mono" : "min-w-0 flex-1 truncate"}>{option.name}</span>
            {option.detail && <span className={isIssue(option) ? "min-w-0 flex-1 truncate text-xs text-muted-foreground" : "max-w-[45%] truncate text-xs text-muted-foreground"} title={option.detail}>{option.detail}</span>}
          </li>
        </Fragment>;
      })}
    </ul>
    {filters.length > 0 && <div aria-hidden="true" className="flex shrink-0 flex-wrap gap-x-3 border-t border-border/60 px-2.5 py-1.5 text-[10px] text-muted-foreground">
      {KEY_HINTS.map(([keys, action]) => <span key={action}><kbd className="font-sans text-foreground/80">{keys}</kbd> {action}</span>)}
    </div>}
  </div>;
}
