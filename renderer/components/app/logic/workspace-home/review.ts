import { FOCUS_SOURCE_LIMIT } from "@shared/focus/home";
import type { FocusInput, HomeFocus, UnreadRepository } from "@shared/types/focus/home.types";
import type { WorkspaceTasksState } from "@/components/app/types";
import type { FocusItem, FocusSnoozePreset, ReviewItem } from "@/components/app/types/workspace-home/focus.types";
import type { TodayAgendaRow } from "@/components/app/types/work-home/todayAgenda.types";

export function reviewSources(items: ReviewItem[], tasks: WorkspaceTasksState, agenda: TodayAgendaRow[], names: ReadonlyMap<string, string>) {
  const sources = new Map<string, ReviewItem>();
  const inputs: FocusInput[] = [];
  const counts = new Map<string, number>();
  function add(item: ReviewItem) {
    const { id, category, title, reason, at, computer } = item;
    const source = computer ? `${item.source}, on ${computer.name}` : item.source;
    const count = counts.get(category) ?? 0;
    if (count >= 12 || inputs.length >= FOCUS_SOURCE_LIMIT || id.length > 1024 || sources.has(id)) return;
    counts.set(category, count + 1);
    sources.set(id, item);
    inputs.push({ ref: id, kind: category, title: title.slice(0, 180), source: source.slice(0, 120), detail: reason.slice(0, 600), at });
  }
  for (const item of items) add(item);
  for (const row of agenda) {
    add({ id: row.key, category: row.kind, source: row.kind === "event" ? "Calendar" : "Scheduled routine",
      title: row.kind === "event" ? row.event.title : row.item.routine.routine.name,
      at: row.at, priority: 1, reason: row.kind === "event" ? (row.event.allDay ? "All day" : `Ends ${row.event.end}`) : "Runs automatically",
      ...(row.kind === "routine" && { workspaceId: row.item.routine.routine.workspaceId }),
      target: { kind: "agenda", key: row.key } });
  }
  const open = Object.entries(tasks).flatMap(([projectId, entry]) => entry.tasks.filter((task) => !task.completed).map((task) => ({ task, projectId })));
  open.sort((a, b) => (a.task.dueDate ?? "9999").localeCompare(b.task.dueDate ?? "9999") || (b.task.updatedAt ?? "").localeCompare(a.task.updatedAt ?? ""));
  for (const { task, projectId } of open.slice(0, 12)) {
    add({ id: JSON.stringify([projectId, task.path, task.updatedAt, task.dueDate]), category: "task", title: task.title,
      reason: task.dueDate ? `Open task due ${task.dueDate}` : "Open task", at: task.updatedAt ?? "", priority: 1,
      workspaceId: projectId, source: names.get(projectId) ?? "Task board", target: { kind: "task", projectId, path: task.path } });
  }
  return { sources, inputs };
}

/** An AI suggestion expires from the UI as soon as its live source disappears. */
export function suggestedItems(review: HomeFocus | null, sources: ReadonlyMap<string, ReviewItem>): FocusItem[] {
  const items: FocusItem[] = [];
  for (const action of review?.actions ?? []) {
    const content = { id: action.id, key: action.key, title: action.title, reason: action.summary, bucket: action.bucket };
    if (action.kind === "mail") {
      items.push({ ...content, at: action.receivedAt, priority: 1, source: `${action.account}${action.previewOnly ? " preview" : ""} · ${action.sender}`,
        ...(action.workspaceId && { workspaceId: action.workspaceId }),
        target: { kind: "mail", url: action.url, lookup: action.subject || action.sender } });
    } else if (action.kind === "external") {
      items.push({ ...content, at: action.at, priority: 1, source: action.source,
        ...(action.workspaceId && { workspaceId: action.workspaceId }),
        target: { kind: "external", category: action.category, url: action.url } });
    } else {
      const item = sources.get(action.ref);
      if (item) {
        // The review can only place items in this computer's workspaces.
        const workspaceId = item.computer ? undefined : action.workspaceId ?? item.workspaceId;
        items.push({ ...item, ...content, ...(workspaceId && { workspaceId }) });
      }
    }
  }
  return items;
}

export function unreadRepositoriesMessage(repositories: readonly UnreadRepository[]): string {
  const names = repositories.map(({ name }) => name).join(", ");
  const reasons = [...new Set(repositories.map(({ reason }) => reason))];
  return `Couldn’t fully check ${names}. ${reasons.join(" ")}`;
}

export function groupFocusBuckets(items: readonly FocusItem[]) {
  const top: FocusItem[] = [];
  const action: FocusItem[] = [];
  const waiting: FocusItem[] = [];
  for (const item of items) {
    if (item.bucket === "top") top.push(item);
    else if (item.bucket === "waiting") waiting.push(item);
    else action.push(item);
  }
  return { top, action, waiting };
}

export function focusThreadDraftPrompt(item: FocusItem): string {
  const heading = item.bucket === "waiting" ? `Follow up: ${item.title.trim()}` : item.title.trim();
  const lines = [heading];
  const reason = item.reason.trim();
  if (reason && reason !== item.title.trim()) lines.push(reason);
  if (item.target.kind === "mail") {
    const context = [item.target.lookup.trim(), item.source.trim()].filter(Boolean).join(" · ");
    if (context) lines.push(`Email: ${context}`);
  } else if (item.target.kind === "external" && item.target.url) {
    lines.push(`Source: ${item.source} (${item.target.url})`);
  }
  return lines.join("\n\n");
}

export function focusMailReplyPrompt(item: FocusItem): string {
  const subject = item.target.kind === "mail" ? item.target.lookup.trim() : item.title.trim();
  const lines = [
    `Draft a concise email reply for my approval regarding "${subject || item.title.trim()}".`,
    item.reason.trim(),
    item.source.trim() ? `Email: ${item.source.trim()}` : ""
  ].filter(Boolean);
  return lines.join("\n\n");
}

export function focusTaskContext(item: FocusItem): string {
  const lines = [item.title.trim(), item.reason.trim(), item.source.trim() ? `Source: ${item.source.trim()}` : ""].filter(Boolean);
  return lines.join("\n\n");
}

export function focusSnoozeTimestamp(preset: FocusSnoozePreset, now: number): number {
  const date = new Date(now);
  if (preset === "later") return now + 3 * 60 * 60 * 1000;
  if (preset === "tomorrow") {
    date.setDate(date.getDate() + 1);
    date.setHours(9, 0, 0, 0);
    return date.getTime();
  }
  const daysUntilMonday = ((8 - date.getDay()) % 7) || 7;
  date.setDate(date.getDate() + daysUntilMonday);
  date.setHours(9, 0, 0, 0);
  return date.getTime();
}

export function focusMutePattern(item: FocusItem): string {
  return `${item.source}: ${item.title}`.trim().slice(0, 160);
}
