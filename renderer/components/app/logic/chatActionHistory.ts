import { formatProviderTransitionText } from "@shared/conversations/providerTransitionSummary";
import { chatActivitySchema } from "@shared/nora-tools/chatActivity";
import { NORA_TOOLS } from "@shared/nora-tools/catalog";
import { noraToolName } from "@shared/nora-tools/toolCalls";
import type { TimelineItem, ToolActivity } from "@shared/types/conversation/contracts.types";
import type { ChatActivityEvent } from "@/components/app/types/chatActivity.types";
import { activityPreview } from "./chatActivity";
import { toolStateLabel } from "./toolStateLabel";

const titles = new Map(Object.entries(NORA_TOOLS).map(([name, tool]) => [name, tool.title]));

/** Command labels may contain the whole command. Only integration identifiers are safe to humanize. */
function actionTitle({ label, details }: ToolActivity, name: string | null): string | null {
  const title = name && titles.get(name);
  if (title) return title;
  switch (details?.category) {
    case "integration": {
      const action = label.replace(/^mcp__.+?__/, "");
      if (!/^[a-zA-Z][a-zA-Z0-9_.-]{0,79}$/.test(action)) return "Use a connector";
      const words = action.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/[_.-]+/g, " ").toLowerCase();
      return words.charAt(0).toUpperCase() + words.slice(1);
    }
    case "search": return "Look up information";
    case "command": return "Run a command";
    case "file": return "Work with files";
    case "agent": return "Delegate work";
    case "image": return "Work with images";
    default: return null;
  }
}

/** Keep only display-safe summaries. Never retain commands, arguments, reasoning or arbitrary tool output. */
export function chatActionHistory(threadId: string, items: readonly TimelineItem[]): ChatActivityEvent[] {
  const events: ChatActivityEvent[] = [];
  const seen = new Set<string>();
  const requests = new Map<string, string>();
  for (const item of items) {
    // chatText is the original DM. The full instruction may contain private runtime context.
    if (item.kind === "message" && item.role === "user" && item.chatText) requests.set(item.runId, activityPreview(item.chatText));
  }
  for (let index = items.length - 1; index >= 0; index--) {
    const item = items[index];
    const base = { id: JSON.stringify([threadId, item.id]), threadId, createdAt: item.createdAt };
    if (item.kind === "milestone" && item.transition) {
      events.push({ ...base, kind: "notice", title: formatProviderTransitionText(item.transition.from, item.transition.to) });
      continue;
    }
    if (item.kind !== "tool" || item.state === "running") continue;
    const name = noraToolName(item.label, item.details?.detail);
    const report = name === "report_activity";
    const title = report ? chatActivitySchema.safeParse(item.output).data : actionTitle(item, name);
    if (!title || (report && item.state !== "completed")) continue;
    // A single turn often checks the same service repeatedly. Keep the latest of each outcome.
    const key = JSON.stringify([item.runId, title, item.state]);
    if (seen.has(key)) continue;
    seen.add(key);
    const request = requests.get(item.runId);
    requests.delete(item.runId);
    const action = request ? { ...base, detail: `“${request}”` } : base;
    if (report) events.push({ ...action, kind: "notice", title });
    else if (item.state === "completed") events.push({ ...action, kind: "completed", title });
    else events.push({ ...action, kind: item.state === "interrupted" || item.state === "declined" ? "interrupted" : "failed",
      title: `${toolStateLabel(item.state)} · ${title}` });
  }
  return events;
}
