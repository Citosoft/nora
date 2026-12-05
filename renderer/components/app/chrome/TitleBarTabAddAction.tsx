import { KeybindingTooltip } from "@/components/app/shared/KeybindingTooltip";
import { useKeybindingLabel } from "@/components/app/hooks/useKeybindings";
import type { TitleBarTabAddActionProps } from "@/components/app/types/titleBarTabStrip.types";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuItem } from "@/components/ui/dropdown-menu";
import { FileText, Globe, MessageSquare, Plus, TerminalSquare } from "lucide-react";

const ADD_BUTTON_CLASS =
  "app-no-drag size-8 shrink-0 rounded-md text-muted-foreground hover:bg-muted hover:text-foreground";

export function TitleBarTabAddAction({
  mode,
  onCreateThread,
  onCreateTerminalFromDefaults,
  onCreateTerminal,
  onCreateBrowser,
  onCreateNote,
  onCreateSpec,
  onCreateTask,
  isCreatingNote,
  isCreatingSpec,
  isCreatingTask,
  terminalLaunchMenuItems
}: TitleBarTabAddActionProps) {
  const newThreadShortcut = useKeybindingLabel("open-create-agent");
  const newTerminalShortcut = useKeybindingLabel("open-create-terminal");
  const newBrowserShortcut = useKeybindingLabel("open-workspace-browser");

  switch (mode) {
    case "threads":
      return (
        <DropdownMenu
          align="end"
          widthClassName="w-72"
          trigger={(
            <Button variant="ghost" size="icon" className={ADD_BUTTON_CLASS} aria-label="New session tab">
              <Plus className="size-4" />
            </Button>
          )}
        >
          <DropdownMenuItem onSelect={onCreateThread}>
            <MessageSquare className="size-4" /><span className="whitespace-nowrap">New thread</span>
            <span className="ml-auto text-[10px] text-muted-foreground">{newThreadShortcut}</span>
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={onCreateTerminalFromDefaults}>
            <TerminalSquare className="size-4" />
            <span className="whitespace-nowrap">New terminal (defaults)</span>
            <span className="ml-auto text-[10px] text-muted-foreground">{newTerminalShortcut}</span>
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={onCreateTerminal}>
            <TerminalSquare className="size-4" />
            <span className="whitespace-nowrap">New terminal…</span>
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={onCreateBrowser}>
            <Globe className="size-4" />
            <span className="whitespace-nowrap">New browser</span>
            <span className="ml-auto text-[10px] text-muted-foreground">{newBrowserShortcut}</span>
          </DropdownMenuItem>
        </DropdownMenu>
      );
    case "terminals":
      return (
        <DropdownMenu
          align="start"
          widthClassName="w-72"
          trigger={(
            <Button variant="ghost" size="icon" className={ADD_BUTTON_CLASS} aria-label="New terminal" tooltip="New terminal">
              <Plus className="size-4" aria-hidden="true" />
            </Button>
          )}
        >
          {terminalLaunchMenuItems}
        </DropdownMenu>
      );
    case "browser":
      return (
        <Button
          variant="ghost"
          size="icon"
          className={ADD_BUTTON_CLASS}
          aria-label="New browser tab"
          tooltip={<KeybindingTooltip label="New browser tab" commandId="open-workspace-browser" />}
          onClick={onCreateBrowser}
        >
          <Plus className="size-4" aria-hidden="true" />
        </Button>
      );
    case "documents":
      return (
        <DropdownMenu
          align="start"
          widthClassName="w-48"
          trigger={(
            <Button variant="ghost" size="icon" className={ADD_BUTTON_CLASS} aria-label="New document" tooltip="New document">
              <Plus className="size-4" aria-hidden="true" />
            </Button>
          )}
        >
          <DropdownMenuItem disabled={isCreatingNote} onSelect={onCreateNote}>
            <FileText className="size-4" aria-hidden="true" />
            <span>New note</span>
          </DropdownMenuItem>
          <DropdownMenuItem disabled={isCreatingSpec} onSelect={onCreateSpec}>
            <FileText className="size-4" aria-hidden="true" />
            <span>New spec</span>
          </DropdownMenuItem>
        </DropdownMenu>
      );
    case "tasks":
      return (
        <Button
          variant="ghost"
          size="icon"
          className={ADD_BUTTON_CLASS}
          aria-label="New task"
          tooltip="New task"
          disabled={isCreatingTask}
          onClick={onCreateTask}
        >
          <Plus className="size-4" aria-hidden="true" />
        </Button>
      );
    case "bots":
    case "files":
    case "issues":
    case "merge-requests":
    case null:
      return null;
  }
}
