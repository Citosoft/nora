import { normalizeAccelerator } from "@shared/keybindings/chord";
import type { KeybindingCommandId } from "@shared/types/keybindings/keybindings.types";
import type { AppImportKeybindingMapping, AppImportSourceKeybinding } from "@main/types/app-import/appImportSource.types";
import { T3_CODE_DEFAULT_CHORDS } from "./defaultKeybindings";

/** T3 Code command ids (packages/contracts/src/keybindings.ts) that have a Nora counterpart. */
const COMMANDS: Readonly<Record<string, KeybindingCommandId>> = {
  "sidebar.toggle": "toggle-workspace-sidebar",
  "diff.toggle": "toggle-changes-sidebar",
  "terminal.toggle": "toggle-local-terminal-dock",
  "terminal.new": "open-create-terminal",
  "terminal.split": "split-terminal-right",
  "terminal.splitVertical": "split-terminal-down",
  "navigation.back": "navigate-back",
  "navigation.forward": "navigate-forward",
  "view.reopenClosed": "reopen-closed-tab",
  "thread.undo": "undo-sidebar-action",
  "thread.jump.1": "jump-to-thread-1",
  "thread.jump.2": "jump-to-thread-2",
  "thread.jump.3": "jump-to-thread-3",
  "thread.jump.4": "jump-to-thread-4",
  "thread.jump.5": "jump-to-thread-5",
  "thread.jump.6": "jump-to-thread-6",
  "thread.jump.7": "jump-to-thread-7",
  "thread.jump.8": "jump-to-thread-8",
  "thread.jump.9": "jump-to-thread-9",
  "thread.previous": "focus-previous-session-tab",
  "thread.next": "focus-next-session-tab",
  "commandPalette.toggle": "open-workspace-quick-search",
  "composer.stash": "stash-composer-prompt",
  "modelPicker.toggle": "composer-open-model-picker",
  "composer.effort": "composer-open-effort-picker",
  "composer.mode": "composer-open-mode-picker",
  "composer.sendAndNewThread": "composer-send-and-new-thread",
  "chat.new": "open-create-agent"
};

function sameChord(left: string, right: string): boolean {
  const normalizedLeft = normalizeAccelerator(left);
  return normalizedLeft !== null ? normalizedLeft === normalizeAccelerator(right) : left.toLowerCase() === right.toLowerCase();
}

export const t3CodeKeybindingMapping: AppImportKeybindingMapping = {
  sourceName: "T3 Code",
  commands: COMMANDS,
  isSourceDefault(binding: AppImportSourceKeybinding): boolean {
    const chord = binding.chord;
    if (chord === null) return false;
    return (T3_CODE_DEFAULT_CHORDS[binding.sourceCommand] ?? []).some((defaultChord) => sameChord(defaultChord, chord));
  }
};
