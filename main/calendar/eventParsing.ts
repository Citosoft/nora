import { toolPayload } from "@main/connectors/toolPayload";
import type { CalendarEvent } from "@shared/types/calendar/calendar.types";
import type { ConnectorToolCallResult } from "@main/types/connectors/connectors.types";

type Fields = Record<string, unknown>;
const isFields = (value: unknown): value is Fields => typeof value === "object" && value !== null && !Array.isArray(value);
const text = (value: unknown): string | undefined => typeof value === "string" && value.trim() ? value.trim() : undefined;
const webUrl = (value: unknown): string | undefined => {
  const candidate = text(value);
  if (!candidate) return undefined;
  try { return ["https:", "http:"].includes(new URL(candidate).protocol) ? candidate : undefined; } catch { return undefined; }
};
const DATE_ONLY = /^(\d{4})-(\d{2})-(\d{2})$/;

interface Moment { iso: string; allDay: boolean; }

/** Accepts a Google-style `{ dateTime | date }` object or a plain string; a bare date is an all-day moment at local midnight. */
function readMoment(value: unknown): Moment | null {
  const raw = isFields(value) ? text(value.dateTime) ?? text(value.date) : text(value);
  if (!raw) return null;
  const day = DATE_ONLY.exec(raw);
  if (day) return { iso: new Date(Number(day[1]), Number(day[2]) - 1, Number(day[3])).toISOString(), allDay: true };
  const time = Date.parse(raw);
  return Number.isNaN(time) ? null : { iso: new Date(time).toISOString(), allDay: false };
}

function firstOf(item: Fields, keys: readonly string[]): unknown {
  for (const key of keys) if (item[key] !== undefined) return item[key];
  return undefined;
}

function joinUrlOf(item: Fields): string | undefined {
  const direct = webUrl(firstOf(item, ["conferenceUrl", "hangoutLink", "hangout_link", "meetingUrl", "meeting_url"]));
  if (direct) return direct;
  const conference = isFields(item.conferenceData) ? item.conferenceData : undefined;
  const video = isFields(conference?.videoEntryPoint) ? webUrl(conference.videoEntryPoint.uri) : undefined;
  if (video) return video;
  const points = Array.isArray(conference?.entryPoints) ? conference.entryPoints : [];
  for (const point of points) if (isFields(point)) { const uri = webUrl(point.uri); if (uri) return uri; }
  return undefined;
}

function readEvent(item: unknown): CalendarEvent | null {
  if (!isFields(item) || item.status === "cancelled") return null;
  const start = readMoment(firstOf(item, ["start", "start_time", "startTime"]));
  if (!start) return null;
  const end = readMoment(firstOf(item, ["end", "end_time", "endTime"]));
  const title = text(firstOf(item, ["summary", "title", "name"])) ?? "Untitled event";
  const id = text(firstOf(item, ["id", "eventId", "event_id"])) ?? `${title}@${start.iso}`;
  const location = text(item.location);
  const link = webUrl(firstOf(item, ["htmlLink", "html_link", "url"]));
  const joinUrl = joinUrlOf(item);
  return { id: id.slice(0, 300), title: title.slice(0, 300), start: start.iso, end: end && end.iso >= start.iso ? end.iso : start.iso, allDay: start.allDay,
    ...(location ? { location: location.slice(0, 300) } : {}), ...(link ? { link } : {}), ...(joinUrl ? { joinUrl } : {}) };
}

/** Calendar replies leave out an empty event list altogether; a reply that still describes the calendar is an empty day, not an unreadable one. */
const CALENDAR_FIELDS = ["timeZone", "accessRole", "summary", "updated", "nextPageToken", "defaultReminders"];
const emptyListOf = (payload: Fields): unknown[] | undefined => CALENDAR_FIELDS.some((key) => key in payload) ? [] : undefined;

/**
 * Reads the events out of a calendar tool's reply, tolerating the shapes calendar servers use (a bare list, or one under
 * `events`, `items` or `results`). Null means the reply was not a list of events at all, so it is never mistaken for an empty day.
 */
export function parseCalendarEvents(result: ConnectorToolCallResult): CalendarEvent[] | null {
  const payload = toolPayload(result);
  const list = Array.isArray(payload) ? payload
    : isFields(payload) ? ["events", "items", "results", "data"].map((key) => payload[key]).find(Array.isArray) ?? emptyListOf(payload) : undefined;
  if (!Array.isArray(list)) return null;
  return list.map(readEvent).filter((event): event is CalendarEvent => event !== null);
}

/** The shape of a reply Nora could not read, without its contents, so the message can say what arrived. */
export function describeCalendarReply(result: ConnectorToolCallResult): string {
  const payload = toolPayload(result);
  if (Array.isArray(payload)) return "a list with no readable events";
  if (isFields(payload)) return `fields ${Object.keys(payload).slice(0, 8).join(", ") || "(none)"}`;
  return result.content.some((part) => part.type === "text" && part.text) ? "text that is not JSON" : "an empty reply";
}
