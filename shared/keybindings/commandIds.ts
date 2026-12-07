/**
 * Stable keybinding command ids. They are persisted in `config/keybindings.json` and targeted by importers,
 * so never rename or reuse an id; retire it and add a new one instead.
 */

/** Commands handled by the app-wide window shortcut listener. */
export const WORKBENCH_KEYBINDING_COMMAND_IDS = [
  "open-workspace-quick-search",
  "open-workspace-switcher",
  "toggle-workspace-sidebar",
  "toggle-changes-sidebar",
  "focus-previous-session-tab",
  "focus-next-session-tab",
  "close-active-session-tab",
  "navigate-back",
  "navigate-forward",
  "reopen-closed-tab",
  "undo-sidebar-action",
  "jump-to-thread-1",
  "jump-to-thread-2",
  "jump-to-thread-3",
  "jump-to-thread-4",
  "jump-to-thread-5",
  "jump-to-thread-6",
  "jump-to-thread-7",
  "jump-to-thread-8",
  "jump-to-thread-9",
  "open-create-terminal",
  "open-add-workspace",
  "open-recent-workspace-1",
  "open-recent-workspace-2",
  "open-recent-workspace-3",
  "open-recent-workspace-4",
  "open-recent-workspace-5",
  "open-workspace-browser",
  "toggle-local-terminal-dock",
  "focus-local-terminal-dock",
  "open-create-agent",
  "open-settings",
  "open-startup-dependencies",
  "open-keyboard-shortcuts"
] as const;

/** Commands handled by the workspace navigation provider: the left rail's views and each workspace's tools. */
export const NAVIGATION_KEYBINDING_COMMAND_IDS = [
  "show-inbox",
  "show-threads",
  "show-bots",
  "show-apps",
  "open-workspace-tasks",
  "open-workspace-workflows",
  "open-workspace-worktrees",
  "open-workspace-merge-requests",
  "open-workspace-issues",
  "open-workspace-documents",
  "open-workspace-library"
] as const;

/** Commands handled by the focused surface that owns them (editor, composer, form, terminal). */
export const SURFACE_KEYBINDING_COMMAND_IDS = [
  "save-document",
  "submit-form",
  "stash-composer-prompt",
  "composer-open-model-picker",
  "composer-open-effort-picker",
  "composer-open-mode-picker",
  "composer-send-and-new-thread",
  "copy-terminal-selection",
  "paste-into-terminal",
  "split-terminal-right",
  "split-terminal-down",
  "close-terminal-pane"
] as const;

export const KEYBINDING_COMMAND_IDS = [
  ...WORKBENCH_KEYBINDING_COMMAND_IDS,
  ...NAVIGATION_KEYBINDING_COMMAND_IDS,
  ...SURFACE_KEYBINDING_COMMAND_IDS
] as const;

/** Recent-workspace commands by list position (index 0 opens the first recent workspace). */
export const RECENT_WORKSPACE_KEYBINDING_COMMAND_IDS = [
  "open-recent-workspace-1",
  "open-recent-workspace-2",
  "open-recent-workspace-3",
  "open-recent-workspace-4",
  "open-recent-workspace-5"
] as const satisfies readonly (typeof WORKBENCH_KEYBINDING_COMMAND_IDS)[number][];

/** Direct tab/thread jump commands by 1-based position. */
export const JUMP_TO_THREAD_KEYBINDING_COMMAND_IDS = [
  "jump-to-thread-1",
  "jump-to-thread-2",
  "jump-to-thread-3",
  "jump-to-thread-4",
  "jump-to-thread-5",
  "jump-to-thread-6",
  "jump-to-thread-7",
  "jump-to-thread-8",
  "jump-to-thread-9"
] as const satisfies readonly (typeof WORKBENCH_KEYBINDING_COMMAND_IDS)[number][];
