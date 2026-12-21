import { parseCalendarEvents } from "@main/calendar/eventParsing";
import { createCalendarService, eventsInRange } from "@main/calendar/calendarService";
import { buildListEventsArgs, googleCalendarProvider, pickListEventsTool, toLocalDateTime } from "@main/calendar/googleCalendarProvider";
import { ConnectorToolError } from "@main/connectors/toolError";
import type { CalendarProvider } from "@main/types/calendar/calendar.types";
import type { ConnectorToolAccess, ConnectorToolCallResult } from "@main/types/connectors/connectors.types";
import type { CalendarEvent } from "@shared/types/calendar/calendar.types";
import type { Connector } from "@shared/types/connectors/connectors.types";
import assert from "node:assert/strict";
import test from "node:test";

const json = (value: unknown): ConnectorToolCallResult => ({ content: [{ type: "text", text: JSON.stringify(value) }] });
const event = (id: string, start: string, end: string, extra: Partial<CalendarEvent> = {}): CalendarEvent => ({ id, title: id, start, end, allDay: false, ...extra });
const connector = (extra: Partial<Connector> = {}): Connector => ({ id: "c1", name: "Google Calendar", serverName: "gcal", url: "https://calendarmcp.googleapis.com/mcp/v1", enabled: true,
  auth: { kind: "oauth", customClient: false, signedIn: true }, access: { workspaces: { mode: "all" }, bots: { mode: "all" } }, status: "connected", tools: [], ...extra }) as unknown as Connector;

test("parseCalendarEvents reads Google-shaped events from text or structured content", () => {
  const items = [
    { id: "a", summary: "Standup", start: { dateTime: "2026-12-14T09:30:00Z" }, end: { dateTime: "2026-12-14T09:45:00Z" }, htmlLink: "https://calendar.google.com/e/a", hangoutLink: "https://meet.google.com/x", location: "Room 1" },
    { id: "b", summary: "Holiday", start: { date: "2026-12-14" }, end: { date: "2026-12-15" } },
    { id: "c", summary: "Gone", status: "cancelled", start: { dateTime: "2026-12-14T10:00:00Z" } },
    { id: "d", summary: "No time" }
  ];
  const fromText = parseCalendarEvents(json({ items }));
  assert.deepEqual(fromText?.map((entry) => entry.id), ["a", "b"]);
  assert.equal(fromText?.[0].joinUrl, "https://meet.google.com/x");
  assert.equal(fromText?.[0].location, "Room 1");
  assert.equal(fromText?.[1].allDay, true);
  assert.equal(fromText?.[1].start, new Date(2026, 11, 14).toISOString());
  assert.deepEqual(parseCalendarEvents({ content: [], structuredContent: { events: items } })?.length, 2);
  assert.equal(parseCalendarEvents(json(items))?.length, 2);
});

test("toLocalDateTime gives local time with no offset or Z, as Google's server asks", () => {
  assert.equal(toLocalDateTime(new Date(2026, 0, 5, 9, 7, 3).toISOString()), "2026-01-05T09:07:03");
});

test("parseCalendarEvents reads Google's list_events reply, including an empty day that omits the events list", () => {
  const [entry] = parseCalendarEvents(json({ timeZone: "Europe/London", events: [{ id: "g", summary: "Call", start: { dateTime: "2026-12-14T10:00:00Z" }, end: { dateTime: "2026-12-14T10:30:00Z" },
    conferenceData: { videoEntryPoint: { uri: "https://meet.google.com/abc" } } }] })) ?? [];
  assert.equal(entry.joinUrl, "https://meet.google.com/abc");
  assert.deepEqual(parseCalendarEvents(json({ timeZone: "Europe/London", summary: "me@example.com", accessRole: "owner" })), []);
});

test("parseCalendarEvents tells an empty day from an unreadable reply", () => {
  assert.deepEqual(parseCalendarEvents(json({ items: [] })), []);
  assert.equal(parseCalendarEvents(json({ message: "ok" })), null);
  assert.equal(parseCalendarEvents({ content: [{ type: "text", text: "not json" }] }), null);
});

test("parseCalendarEvents drops non-web links and fixes an end before the start", () => {
  const [entry] = parseCalendarEvents(json([{ id: "x", title: "T", start: "2026-12-14T10:00:00Z", end: "2026-12-14T09:00:00Z", htmlLink: "javascript:alert(1)" }])) ?? [];
  assert.equal(entry.link, undefined);
  assert.equal(entry.end, entry.start);
});

test("pickListEventsTool and buildListEventsArgs adapt to the tool's own names", () => {
  const tools = [{ name: "list_calendars" }, { name: "get_event" }, { name: "list_events", inputSchema: { properties: { calendarId: {}, timeMin: {}, timeMax: {}, singleEvents: {}, orderBy: {}, maxResults: {} } } }];
  const tool = pickListEventsTool(tools);
  assert.equal(tool?.name, "list_events");
  const range = { from: new Date(2026, 11, 14, 0, 0, 0).toISOString(), to: new Date(2026, 11, 15, 0, 0, 0).toISOString() };
  assert.deepEqual(buildListEventsArgs(tool!, range), { timeMin: "2026-12-14T00:00:00", timeMax: "2026-12-15T00:00:00", singleEvents: true, orderBy: "startTime", maxResults: 100 });
  const snake = { name: "search_events", inputSchema: { properties: { start_time: {}, end_time: {} } } };
  assert.equal(pickListEventsTool([snake])?.name, "search_events");
  assert.deepEqual(buildListEventsArgs(snake, range), { start_time: "2026-12-14T00:00:00", end_time: "2026-12-15T00:00:00" });
  assert.equal(buildListEventsArgs({ name: "list_events", inputSchema: { properties: { query: {} } } }, { from: "A", to: "B" }), null);
});

test("googleCalendarProvider recognises only Google's calendar server", () => {
  assert.equal(googleCalendarProvider.matches(connector()), true);
  assert.equal(googleCalendarProvider.matches(connector({ url: "https://mcp.example.com/mcp" })), false);
});

test("eventsInRange keeps overlapping events, earliest first", () => {
  const range = { from: "2026-12-14T00:00:00.000Z", to: "2026-12-15T00:00:00.000Z" };
  const kept = eventsInRange([event("late", "2026-12-14T15:00:00.000Z", "2026-12-14T16:00:00.000Z"), event("before", "2026-12-13T10:00:00.000Z", "2026-12-13T11:00:00.000Z"),
    event("overnight", "2026-12-13T23:00:00.000Z", "2026-12-14T01:00:00.000Z"), event("after", "2026-12-15T00:00:00.000Z", "2026-12-15T01:00:00.000Z")], range);
  assert.deepEqual(kept.map((entry) => entry.id), ["overnight", "late"]);
});

const RANGE = { workspaceId: "w1", from: "2026-12-14T00:00:00.000Z", to: "2026-12-15T00:00:00.000Z" };
function serviceWith(connectors: Connector[], provider: Partial<CalendarProvider>) {
  const access = { available: () => connectors, call: async () => json([]) } as unknown as ConnectorToolAccess;
  return createCalendarService({ connectors: access, providers: [{ id: "t", matches: () => true, events: async () => [], ...provider }] });
}

test("the calendar service reports each way a calendar can be unavailable", async () => {
  assert.deepEqual(await serviceWith([], {}).day(RANGE), { status: "not-connected" });
  assert.deepEqual(await serviceWith([connector({ enabled: false })], {}).day(RANGE), { status: "not-connected" });
  assert.deepEqual(await serviceWith([connector({ status: "needs-auth" })], {}).day(RANGE), { status: "needs-sign-in", calendarName: "Google Calendar" });
  const signedOut = serviceWith([connector()], { events: async () => { throw new ConnectorToolError("needs-auth", "Sign in"); } });
  assert.equal((await signedOut.day(RANGE)).status, "needs-sign-in");
  const failed = await serviceWith([connector()], { events: async () => { throw new Error("Boom"); } }).day(RANGE);
  assert.deepEqual(failed, { status: "failed", calendarName: "Google Calendar", message: "Boom" });
});

test("the calendar service prefers a signed-in calendar and filters to the range", async () => {
  const day = await serviceWith([connector({ id: "out", status: "needs-auth" }), connector({ id: "in" })],
    { events: async (found) => [event(found.id, "2026-12-14T09:00:00.000Z", "2026-12-14T10:00:00.000Z"), event("old", "2026-12-10T09:00:00.000Z", "2026-12-10T10:00:00.000Z")] }).day(RANGE);
  assert.deepEqual(day.status === "ready" ? day.events.map((entry) => entry.id) : null, ["in"]);
});
