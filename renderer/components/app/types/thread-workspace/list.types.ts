import type { threadSortSchema } from "@/components/app/logic/thread-workspace/sorting";
import type { z } from "zod";
import type { threadSourceFilterSchema } from "@/components/app/logic/thread-workspace/sources";
import type { ProviderBinding } from "@shared/types/conversation/contracts.types";
import type { ExternalSessionEntry } from "../externalSessions.types";
import type { ThreadNavigationRow } from "./ports.types";

export type ThreadSourceFilter = z.infer<typeof threadSourceFilterSchema>;
export interface ThreadSourceOption { id: ThreadSourceFilter; label: string; providerKind: ProviderBinding["kind"] | null; }
/** What an outside thread's row is waiting on while Nora imports it. */
export type ResumableThreadAction = "open" | "pin" | "settle";
export interface ResumableThreadBusy { key: string; action: ResumableThreadAction; }
export interface ResumableThreadRow extends Omit<ThreadNavigationRow, "target"> {
  /** `pending` is this row's own action; `disabled` is set while any outside thread is importing. */
  target: { kind: "external"; entry: ExternalSessionEntry; pending: ResumableThreadAction | null; disabled: boolean };
}
export type ThreadListRow = ThreadNavigationRow | ResumableThreadRow;
/** A group's rows after its preview limit; `limited` means the group has more threads than the preview holds. */
export interface ThreadGroupPreview { rows: ThreadListRow[]; hidden: number; limited: boolean; }
export interface ThreadAgeProps { updatedAt: string; now: number; className?: string; }
/** The row's trailing slot: the age, swapped for hover/focus actions (pin and settle/reopen) without shifting the row. */
export interface ThreadAgePinSlotProps {
  updatedAt: string;
  now: number;
  title: string;
  pinned: boolean;
  selected?: boolean;
  settled?: boolean;
  /** Absent for rows that cannot be pinned, which keep showing their age. */
  onTogglePin: (() => void) | null;
  /** Absent for rows that cannot be settled (such as drafts or surfaces without settlement). */
  onToggleSettled?: (() => void) | null;
  /** True while settling is unavailable (e.g. the thread is active or has queued work). */
  settleDisabled?: boolean;
  /** True while an outside thread is importing, when another import cannot start. */
  disabled?: boolean;
}
export interface ThreadAgeValue { label: string; description: string; }

export type ThreadSort = z.infer<typeof threadSortSchema>;
export interface ThreadSortEntry { id: string; title: string; updatedAt: string; }
export interface ThreadSortOption { id: ThreadSort; label: string; }
/** Who a thread runs as: group members, the bot, the provider's logo, or a draft mark for an unstarted thread with no provider yet. */
export interface ThreadRowIdentityProps {
  row: Pick<ThreadNavigationRow, "group" | "bot" | "providerKind" | "providerConnection" | "status"> & { target: Pick<ThreadListRow["target"], "kind"> };
  /** Readable provider name for the logo's label; falls back to the provider kind. */
  providerLabel?: string;
  size?: "sm" | "md";
}

export type ThreadRowStatusDotTone = "destructive" | "warning" | "primary" | "success";
export interface ThreadRowStatusDot {
  tone: ThreadRowStatusDotTone;
  pulse: boolean;
  label: string;
}
export interface ThreadRowPresentation {
  requestLabel: string | null;
  activityDate: string | null;
  ariaLabel: string;
  statusDot: ThreadRowStatusDot | null;
}
