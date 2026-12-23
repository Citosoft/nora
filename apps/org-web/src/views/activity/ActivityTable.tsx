import { ACTIVITY_CATEGORY_LABELS, presentActivityEvent } from "@shared/org-server/activityPresentation";
import { groupByDay } from "@/logic/activityFeed";
import { formatDay, formatTime } from "@/logic/dates";
import type { ActivityTableProps } from "@/types/activity.types";

export function ActivityTable({ events, members }: ActivityTableProps) {
  const days = groupByDay(events.map((event) => presentActivityEvent(event, members)));
  const now = Date.now();
  return (
    <div className="table-scroll">
      <table className="activity" aria-label="Activity">
        <thead><tr><th scope="col">Time</th><th scope="col">Event</th><th scope="col">Type</th></tr></thead>
        {days.map((day) => (
          <tbody key={day.key}>
            <tr className="day"><th scope="rowgroup" colSpan={3}>{formatDay(day.events[0]?.at ?? day.key, now)}</th></tr>
            {day.events.map((event) => (
              <tr key={event.seq}>
                <td><time dateTime={event.at} title={new Date(event.at).toLocaleString(undefined, { dateStyle: "full", timeStyle: "long" })}>{formatTime(event.at)}</time></td>
                <td>{event.summary}{event.detail && <small>{event.detail}</small>}</td>
                <td>{ACTIVITY_CATEGORY_LABELS[event.category]}</td>
              </tr>
            ))}
          </tbody>
        ))}
      </table>
    </div>
  );
}
