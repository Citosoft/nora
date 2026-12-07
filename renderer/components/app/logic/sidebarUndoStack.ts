import type { SidebarUndoEntry, SidebarUndoStack } from "@/components/app/types/sidebarUndo.types";

const MAX_UNDO_ENTRIES = 20;
const DEFAULT_UNDO_WINDOW_MS = 60_000;

export function createSidebarUndoStack(now: () => number = Date.now, windowMs = DEFAULT_UNDO_WINDOW_MS): SidebarUndoStack {
  let entries: SidebarUndoEntry[] = [];
  let replaying = false;

  const prune = (currentTime: number): void => {
    entries = entries.filter((entry) => currentTime - entry.recordedAt <= windowMs);
  };

  return {
    record(entry) {
      if (replaying) return;
      const recordedAt = now();
      prune(recordedAt);
      entries.push({ ...entry, recordedAt });
      if (entries.length > MAX_UNDO_ENTRIES) {
        entries = entries.slice(entries.length - MAX_UNDO_ENTRIES);
      }
    },
    peek() {
      prune(now());
      return entries[entries.length - 1] ?? null;
    },
    async undoLatest() {
      prune(now());
      const entry = entries.pop() ?? null;
      if (!entry) return null;
      replaying = true;
      try {
        await entry.undo();
      } finally {
        replaying = false;
      }
      return entry;
    },
    clear() {
      entries = [];
    }
  };
}

/** App-wide sidebar undo stack shared between the thread store and the workbench Cmd+Z shortcut. */
export const appSidebarUndoStack: SidebarUndoStack = createSidebarUndoStack();
