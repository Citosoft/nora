import { TitleBarAddButton } from "@/components/app/chrome/TitleBarAddButton";
import { KeybindingTooltip } from "@/components/app/shared/KeybindingTooltip";
import { useKeybindingLabel } from "@/components/app/hooks/useKeybindings";
import type { TitleBarTabAddActionProps } from "@/components/app/types/titleBarTabStrip.types";
import { DropdownMenu, DropdownMenuItem } from "@/components/ui/dropdown-menu";
import { FileText, Globe, MessageSquare, TerminalSquare } from "lucide-react";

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
            <TitleBarAddButton aria-label="New session tab" />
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
            <TitleBarAddButton aria-label="New terminal" tooltip="New terminal" />
          )}
        >
          {terminalLaunchMenuItems}
        </DropdownMenu>
      );
    case "browser":
      return (
        <TitleBarAddButton
          aria-label="New browser tab"
          tooltip={<KeybindingTooltip label="New browser tab" commandId="open-workspace-browser" />}
          onClick={onCreateBrowser}
        />
      );
    case "documents":
      return (
        <DropdownMenu
          align="start"
          widthClassName="w-48"
          trigger={(
            <TitleBarAddButton aria-label="New document" tooltip="New document" />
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
        <TitleBarAddButton
          aria-label="New task"
          tooltip="New task"
          disabled={isCreatingTask}
          onClick={onCreateTask}
        />
      );
    case "bots":
    case "files":
    case "issues":
    case "merge-requests":
    case null:
      return null;
  }
}
