import { Bot, Check, ChevronDown, CircleDot, FileText, GitPullRequest, Globe, Layers, ListTodo, MessagesSquare, TerminalSquare } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { useState } from "react";
import type { TitleBarTabMode, TitleBarTabModeToggleProps } from "@/components/app/types/titleBarTabStrip.types";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

const MODE_OPTIONS: readonly { mode: TitleBarTabMode; label: string; icon: LucideIcon }[] = [
  { mode: "threads", label: "Threads", icon: MessagesSquare },
  { mode: "bots", label: "Bots", icon: Bot },
  { mode: "terminals", label: "Terminals", icon: TerminalSquare },
  { mode: "browser", label: "Browser", icon: Globe },
  { mode: "documents", label: "Documents", icon: FileText },
  { mode: "tasks", label: "Tasks", icon: ListTodo },
  { mode: "issues", label: "Issues", icon: CircleDot },
  { mode: "merge-requests", label: "Requests", icon: GitPullRequest }
];

/**
 * Compact popout toggle at the start of the title-bar tab strip so the user can preview
 * and jump to another mode's open tabs without giving up horizontal tab space.
 */
export function TitleBarTabModeToggle({ activeMode, counts, onSelect }: TitleBarTabModeToggleProps) {
  const [open, setOpen] = useState(false);
  const current = MODE_OPTIONS.find((option) => option.mode === activeMode) ?? null;
  const ActiveIcon = current?.icon ?? Layers;
  const triggerLabel = current ? `Showing ${current.label} tabs — switch tab strip` : "Show tabs from another mode";

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          aria-label={triggerLabel}
          tooltip={current ? `${current.label} tabs` : "Switch tab strip"}
          className={cn(
            "app-no-drag h-8 shrink-0 gap-1 rounded-md border border-border/50 bg-foreground/[0.03] px-2 text-xs transition",
            open
              ? "bg-foreground/[0.1] text-foreground"
              : "text-muted-foreground hover:bg-foreground/[0.06] hover:text-foreground"
          )}
        >
          <ActiveIcon className="size-3.5 shrink-0" aria-hidden="true" />
          <ChevronDown className="size-3 shrink-0 opacity-70" aria-hidden="true" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-52 p-1" aria-label="Tab strip mode">
        {MODE_OPTIONS.map(({ mode, label, icon: Icon }) => {
          const count = counts[mode];
          const selected = activeMode === mode;
          return (
            <Button
              key={mode}
              type="button"
              variant="ghost"
              aria-pressed={selected}
              className={cn(
                "flex h-8 w-full items-center justify-start gap-2 rounded-sm px-2 text-xs font-normal",
                selected ? "bg-foreground/[0.08] font-medium text-foreground" : "text-muted-foreground hover:text-foreground"
              )}
              onClick={() => {
                onSelect(mode);
                setOpen(false);
              }}
            >
              <Icon className="size-3.5 shrink-0" aria-hidden="true" />
              <span className="min-w-0 flex-1 truncate text-left">{label}</span>
              {count > 0 ? (
                <span className="text-[11px] tabular-nums text-muted-foreground">{count}</span>
              ) : null}
              <Check className={cn("size-3.5 shrink-0", selected ? "opacity-100" : "opacity-0")} aria-hidden="true" />
            </Button>
          );
        })}
      </PopoverContent>
    </Popover>
  );
}
