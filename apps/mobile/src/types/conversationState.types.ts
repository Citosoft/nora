import type { TurnActivity } from "@shared/types/conversation/turnActivity.types";
import type { ConversationRun, TimelineItem } from "@shared/types/conversation/contracts.types";
import type { ConversationView } from "@shared/types/conversation/conversationView.types";
import type { ConversationSummary } from "@shared/types/conversation/queries.types";

/** What a conversation is doing, as shown in lists and headers. */
export type ExecutionStateKind = "working" | "needs-approval" | "needs-input" | "queued" | "failed" | "stopped" | "done" | "idle";
export type StatusTone = "neutral" | "active" | "attention" | "danger" | "success";

export interface ExecutionState {
  kind: ExecutionStateKind;
  label: string;
  tone: StatusTone;
}

export type RunSnapshot = Pick<ConversationRun, "id" | "state" | "createdAt" | "updatedAt" | "failure">;

/** Timeline entries ready to render: subagent activity is nested under its subagent instead of interleaved. */
export type TimelineEntry =
  | { kind: "time"; at: string; before: string }
  | { kind: "tools"; runId: string; items: TimelineItemOf<"tool">[] }
  | { kind: "reasoning"; runId: string; items: TimelineItemOf<"reasoning">[] }
  | { kind: "item"; item: Exclude<TimelineItem, { kind: "subagent" | "tool" | "reasoning" }> }
  | { kind: "subagent"; item: Extract<TimelineItem, { kind: "subagent" }>; children: Extract<TimelineItem, { kind: "tool" }>[] };

export type TimelineItemOf<K extends TimelineItem["kind"]> = Extract<TimelineItem, { kind: K }>;

export type ChatSectionId = "needs-you" | "running" | "today" | "yesterday" | "week" | "earlier";

export interface ChatSection {
  id: ChatSectionId;
  title: string;
  items: ConversationSummary[];
}

export interface TurnStatus { activity: TurnActivity | null; label: string | null; }

/** The thread a bot is working in for a chat, with its timeline once loaded. */
export interface ChatWork { thread: ConversationSummary | null; view: ConversationView | null; }
