import { entryTime } from "@/components/app/logic/routineCalendar";
import { noraSystemClient } from "@/components/app/clients/noraSystemClient";
import { BotAvatar } from "@/components/app/shared/BotAvatar";
import { Button } from "@/components/ui/button";
import type { CalendarDayState, TodayAgendaRow, TodaySectionProps } from "@/components/app/types/work-home/todayAgenda.types";

function AgendaRow({ row }: { row: TodayAgendaRow }) {
  if (row.kind === "routine") {
    const { entry, routine: { routine, bot } } = row.item;
    return <div className="flex items-center gap-2 text-sm">
      <time dateTime={entry.at} className="w-12 shrink-0 tabular-nums">{entryTime(entry.at)}</time>
      {bot && <BotAvatar avatar={bot.avatar} size={22} label={bot.name} />}
      <span className="truncate">{routine.name}</span>
    </div>;
  }
  const { event, inProgress } = row;
  return <div className="flex items-center gap-2 text-sm">
    {event.allDay ? <span className="w-12 shrink-0 text-xs text-muted-foreground">All day</span>
      : <time dateTime={event.start} className="w-12 shrink-0 tabular-nums">{entryTime(event.start)}</time>}
    <span className="min-w-0 flex-1 truncate" title={event.location ? `${event.title} · ${event.location}` : event.title}>{event.title}</span>
    {inProgress && <span className="shrink-0 text-xs text-muted-foreground">Now</span>}
    {event.joinUrl && !event.allDay && <Button size="sm" variant="outline" className="h-6 px-2 text-xs" aria-label={`Join ${event.title}`}
      onClick={() => { if (event.joinUrl) void noraSystemClient.openExternalUrl(event.joinUrl); }}>Join</Button>}
  </div>;
}

/** What the calendar says about connecting, when it has no events to show. */
function CalendarNotice({ day, onConnect }: { day: CalendarDayState; onConnect: (() => void) | null }) {
  if (day.status === "not-connected") return onConnect ? <Button size="sm" variant="outline" onClick={onConnect}>Connect your calendar</Button> : null;
  if (day.status === "needs-sign-in") return onConnect ? <Button size="sm" variant="outline" onClick={onConnect}>Sign in to {day.calendarName}</Button> : null;
  if (day.status === "failed") return <p role="status" className="text-xs text-muted-foreground">Couldn’t read {day.calendarName}: {day.message}</p>;
  if (day.status === "error") return <p role="status" className="text-xs text-muted-foreground">{day.message}</p>;
  return null;
}

/** What is still on today: calendar events plus routines and bots that will run later. */
export function TodaySection({ agenda, onConnect }: TodaySectionProps) {
  const { rows, loadingAny, error, day } = agenda;
  return <section aria-labelledby="work-home-today" className="space-y-3">
    <h2 id="work-home-today" className="font-semibold">Today’s schedule</h2>
    {rows.map((row) => <div key={row.key} id={`agenda-${row.key}`} tabIndex={-1} className="rounded focus:ring-2 focus:ring-ring"><AgendaRow row={row} /></div>)}
    {!rows.length && <p className="text-sm text-muted-foreground">{error ?? (loadingAny ? "Loading…" : "Nothing else scheduled today.")}</p>}
    <CalendarNotice day={day} onConnect={onConnect} />
  </section>;
}
