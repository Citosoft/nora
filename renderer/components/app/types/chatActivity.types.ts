export type ChatActivityKind = "started" | "completed" | "failed" | "interrupted" | "waiting" | "notice";
export interface ChatActivityEvent {
  id: string;
  kind: ChatActivityKind;
  title: string;
  detail?: string;
  createdAt: string;
  threadId: string | null;
}
export interface ChatActivityTimelineProps {
  events: readonly ChatActivityEvent[];
  /** Entries older than this start hidden; null shows everything. */
  hideAfterDays: number | null;
  now: number;
  onOpenThread(id: string): void;
}
/** Entries shown straight away, and older ones waiting behind the reveal control. */
export interface ChatActivityPartition { recent: ChatActivityEvent[]; hidden: ChatActivityEvent[]; }
/** What clearing would remove; `newest` is also the point the chat is cleared through. */
export interface ChatActivityClearScope { count: number; oldest: string; newest: string; }
/** A chat's activity with cleared entries removed, how long entries stay visible, and how to clear them. */
export interface ChatActivityView {
  events: readonly ChatActivityEvent[];
  hideAfterDays: number | null;
  /** Null where activity cannot be cleared from here. */
  onClear: ((through: string) => Promise<void>) | null;
}
export interface ChatActivitySectionProps {
  activity: ChatActivityView;
  now: number;
  onOpenThread(id: string): void;
}
export interface ChatActivityClearDialogProps {
  /** Null while closed. */
  scope: ChatActivityClearScope | null;
  onCancel(): void;
  onConfirm(through: string): Promise<void>;
}
