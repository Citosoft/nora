import { isBotIntroPrompt } from "@shared/bots/intro";
import type { TimelineItem } from "@shared/types/conversation/contracts.types";
import type { TimelineEntry } from "@/types/conversationState.types";

/** Nothing could be compared: a folder without Git, or a chat, which has no changes of its own. Saying so after every reply is only noise. */
function nothingToReview(item: TimelineItem, isChat: boolean): boolean {
  return item.kind === "review" && item.result.status === "unavailable" && (isChat || item.result.reason === "unsupported");
}

/** One stable tool history per turn, visible reasoning, and nested subagent tools. */
export function buildTimelineEntries(items: readonly TimelineItem[], isChat = false): TimelineEntry[] {
  const subagentIds = new Set(items.flatMap((item) => item.kind === "subagent" ? [item.nativeId] : []));
  const children = new Map<string, Extract<TimelineItem, { kind: "tool" }>[]>();
  const entries: TimelineEntry[] = [];
  const tools = new Map<string, Extract<TimelineItem, { kind: "tool" }>[]>();
  for (const item of items) {
    // The prompt that has a new bot introduce itself is Nora's, not something the user said.
    if (item.kind === "message" && item.role === "user" && isBotIntroPrompt(item.text)) continue;
    if (nothingToReview(item, isChat)) continue;
    const parentId = item.kind === "tool" ? item.details?.parentId : undefined;
    if (item.kind === "tool" && parentId && subagentIds.has(parentId)) {
      children.set(parentId, [...(children.get(parentId) ?? []), item]);
      continue;
    }
    if (item.kind === "tool") {
      const group = tools.get(item.runId);
      if (group) group.push(item);
      else {
        const items = [item];
        tools.set(item.runId, items);
        entries.push({ kind: "tools", runId: item.runId, items });
      }
      continue;
    }
    if (item.kind === "reasoning") {
      if (!item.text.trim()) continue;
      const previous = entries.at(-1);
      if (previous?.kind === "reasoning" && previous.runId === item.runId) previous.items.push(item);
      else entries.push({ kind: "reasoning", runId: item.runId, items: [item] });
      continue;
    }
    entries.push(item.kind === "subagent" ? { kind: "subagent", item, children: [] } : { kind: "item", item });
  }
  return entries.map((entry) => entry.kind === "subagent" ? { ...entry, children: children.get(entry.item.nativeId) ?? [] } : entry);
}

/** The text a chat shows for a message: the user's own words when the instruction wrapped them. */
export function messageText(item: Extract<TimelineItem, { kind: "message" }>): string {
  return item.chatText ?? item.text;
}

/** Group keys survive streaming updates and loading older tool history. */
export function timelineEntryKey(entry: TimelineEntry): string {
  switch (entry.kind) {
    case "time": return `time:${entry.before}`;
    case "tools": return `tools:${entry.runId}`;
    case "reasoning": return `reasoning:${entry.items[0]?.id}`;
    case "item":
    case "subagent": return entry.item.id;
  }
}

/** Each finished turn's last assistant message: the reply worth copying or sharing, rather than every step along the way. */
export function closingMessageIds(items: readonly TimelineItem[], activeRunIds: ReadonlySet<string>): Set<string> {
  const closing = new Map<string, string>();
  for (const item of items) {
    if (item.kind === "message" && item.role === "assistant" && item.complete && item.text.trim() && !activeRunIds.has(item.runId)) closing.set(item.runId, item.id);
  }
  return new Set(closing.values());
}
