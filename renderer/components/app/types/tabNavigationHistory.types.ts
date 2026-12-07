export interface ClosedTabRecord {
  kind: "native-thread" | "file" | "browser" | "terminal";
  id: string;
  label: string;
  conversationId?: string;
  path?: string;
  url?: string;
}

export interface TabNavigationHistoryState {
  entries: readonly string[];
  index: number;
}
