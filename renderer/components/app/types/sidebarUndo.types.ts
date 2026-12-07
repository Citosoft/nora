export type SidebarUndoActionKind = "settle" | "pin";

export interface SidebarUndoEntry {
  kind: SidebarUndoActionKind;
  label: string;
  recordedAt: number;
  undo: () => Promise<void> | void;
}

export interface SidebarUndoStack {
  record(entry: Omit<SidebarUndoEntry, "recordedAt">): void;
  undoLatest(): Promise<SidebarUndoEntry | null>;
  peek(): SidebarUndoEntry | null;
  clear(): void;
}
