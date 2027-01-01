import { KeybindingTooltip } from "@/components/app/shared/KeybindingTooltip";
import { useState } from "react";
import { Activity, BookOpen, CircleHelp, Compass, Keyboard, Moon, Settings, Sun, TerminalSquare, Wrench } from "lucide-react";
import { APP_DOCS_URL } from "@shared/appMeta";
import { noraSystemClient } from "@/components/app/clients/noraSystemClient";
import { NoraGlyph } from "@/components/app/shared/NoraGlyph";
import type { AppToolsProps, AppToolAction } from "@/components/app/types/workspaceUtilities.types";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

export function AppTools({ collapsed = false, settingsActive = false, ...actions }: AppToolsProps) {
  const [open, setOpen] = useState(false);
  const buttonSize = "size-8";
  const helpActions: AppToolAction[] = [
    { label: "Documentation", icon: BookOpen, run: () => { void noraSystemClient.openExternalUrl(APP_DOCS_URL); } },
    { label: "Keyboard shortcuts", icon: Keyboard, run: actions.onOpenKeyboardShortcuts, commandId: "open-keyboard-shortcuts" },
    { label: "Startup dependencies", icon: Wrench, run: actions.onOpenStartupDependencies, commandId: "open-startup-dependencies" },
    { label: "Resource monitor", icon: Activity, run: actions.onOpenResourceMonitor },
    { label: "Open onboarding", icon: Compass, run: actions.onOpenOnboarding },
    { label: "Submit issue", icon: CircleHelp, run: actions.onSubmitIssue }
  ];
  const run = (action?: () => void): void => { setOpen(false); action?.(); };
  const themeLabel = `Switch to ${actions.resolvedTheme === "dark" ? "light" : "dark"} theme`;
  const footerActions: AppToolAction[] = [
    { label: "Home terminal", icon: TerminalSquare, run: actions.onOpenHomeTerminal, commandId: "focus-local-terminal-dock" },
    { label: themeLabel, icon: actions.resolvedTheme === "dark" ? Sun : Moon, run: actions.onToggleTheme }
  ];
  return <nav aria-label="App tools" className={collapsed ? "flex flex-col items-center gap-1" : "contents"}>
    {footerActions.map(({ label, icon: Icon, run: action, commandId }) => action && <Button key={label} type="button" variant="ghost" size="icon" className={`${buttonSize} text-muted-foreground`} aria-label={label} tooltip={<KeybindingTooltip label={label} commandId={commandId} />} onClick={action}>
      <Icon className="size-4" aria-hidden="true" />
    </Button>)}
    <Button type="button" variant="ghost" size="icon" aria-label="Open settings" aria-pressed={settingsActive} tooltip={<KeybindingTooltip label="Settings" commandId="open-settings" />} onClick={() => run(actions.onOpenSettings)} className={`${buttonSize} ${settingsActive ? "bg-accent text-foreground" : "text-muted-foreground"}`}><Settings className="size-4" aria-hidden="true" /></Button>
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild><Button type="button" variant="ghost" size="icon" aria-label="Open help menu" tooltip="Help and about" className={`${buttonSize} text-muted-foreground`}><CircleHelp className="size-4" aria-hidden="true" /></Button></PopoverTrigger>
      <PopoverContent side={collapsed ? "right" : "top"} align="start" className="w-64 max-h-[70vh] overflow-y-auto p-1.5" aria-label="Help and about">
        <p className="px-3 py-2 text-xs font-medium">Help and about</p>
        {helpActions.map(({ label, icon: Icon, run: action, commandId }) => <Button key={label} variant="ghost" className="h-9 w-full justify-start text-xs" tooltip={commandId ? <KeybindingTooltip label={label} commandId={commandId} /> : undefined} onClick={() => run(action)}><Icon className="size-4" aria-hidden="true" />{label}</Button>)}
        <Button variant="ghost" className="h-9 w-full justify-start text-xs" onClick={() => run(actions.onOpenAbout)}><NoraGlyph className="size-4" />About Nora</Button>
      </PopoverContent>
    </Popover>
  </nav>;
}
