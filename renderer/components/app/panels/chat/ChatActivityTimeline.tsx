import { useState } from "react";
import { CircleAlert, CircleCheck, CircleHelp, CircleStop, GitBranch, MessageSquare } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { partitionActivity } from "@/components/app/logic/chatActivityVisibility";
import type { ChatActivityKind, ChatActivityTimelineProps } from "@/components/app/types/chatActivity.types";

const PAGE_SIZE = 12;
const MORE = "ml-6 rounded px-1 py-1 text-left text-xs text-muted-foreground hover:underline focus-visible:outline focus-visible:outline-ring";
const ICONS: Record<ChatActivityKind, LucideIcon> = {
  started: GitBranch, completed: CircleCheck,
  failed: CircleAlert, interrupted: CircleStop, waiting: CircleHelp, notice: MessageSquare
};

/** Newest events first, with saved timestamps and links to the work behind each event. Entries past the age limit wait behind a reveal control. */
export function ChatActivityTimeline({ events, hideAfterDays, now, onOpenThread }: ChatActivityTimelineProps) {
  const [limit, setLimit] = useState(PAGE_SIZE);
  const [revealed, setRevealed] = useState(false);
  const { recent, hidden } = partitionActivity(events, hideAfterDays, now);
  const shown = revealed ? events : recent;
  if (!events.length) return <p className="px-2 pb-2 text-xs text-muted-foreground">No activity yet.</p>;
  return <>{shown.length > 0 && <ol aria-label="Chat activity" className="ml-3 border-l border-border/60">{shown.slice(0, limit).map((event) => {
    const Icon = ICONS[event.kind];
    const threadId = event.threadId;
    const description = event.detail ? `${event.title}\n${event.detail}` : event.title;
    return <li key={event.id} className="relative flex min-w-0 items-center gap-2 py-1.5 pl-4 pr-2 text-xs">
      <span className={`absolute -left-2 top-1/2 flex size-4 -translate-y-1/2 items-center justify-center bg-background ${event.kind === "completed" ? "text-green-700 dark:text-green-400" : "text-muted-foreground"}`}>
        <Icon aria-hidden="true" className="size-3" />
      </span>
      {threadId ? <button type="button" onClick={() => onOpenThread(threadId)}
        title={description} aria-label={description}
        className="min-w-0 flex-1 rounded text-left hover:underline focus-visible:outline focus-visible:outline-ring">
        <span className="line-clamp-2 break-words">{event.title}</span>
        {event.detail && <span className="line-clamp-2 break-words text-muted-foreground">{event.detail}</span>}
      </button>
        : <p title={description} className="line-clamp-2 min-w-0 flex-1 break-words">{event.title}</p>}
      <time dateTime={event.createdAt} title={new Date(event.createdAt).toLocaleString()} className="shrink-0 whitespace-nowrap text-[9px] text-muted-foreground">
        {new Date(event.createdAt).toLocaleString([], { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}
      </time>
    </li>;
  })}</ol>}
    {shown.length > limit && <button type="button" className={MORE}
      onClick={() => setLimit(current => current + PAGE_SIZE)}>Show older activity</button>}
    {hidden.length > 0 && (revealed || recent.length <= limit) && <button type="button" aria-expanded={revealed} className={MORE}
      onClick={() => { setLimit(current => revealed ? PAGE_SIZE : current + PAGE_SIZE); setRevealed(!revealed); }}>
      {revealed ? `Hide activity older than ${days(hideAfterDays)}` : `Show ${hidden.length} hidden, older than ${days(hideAfterDays)}`}</button>}
  </>;
}

const days = (count: number | null): string => count === 1 ? "1 day" : `${count} days`;
