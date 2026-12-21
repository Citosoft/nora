import { CONNECTOR_GALLERY } from "@shared/connectors/gallery";
import type { McpTool } from "@shared/types/provider/mcp.types";
import type { CalendarProvider } from "@main/types/calendar/calendar.types";
import type { JsonValue } from "@main/jsonValue";
import { describeCalendarReply, parseCalendarEvents } from "./eventParsing";

const GOOGLE_CALENDAR_HOST = new URL(CONNECTOR_GALLERY.find((entry) => entry.id === "google-calendar")?.url ?? "https://calendarmcp.googleapis.com").host;
const START_KEYS = ["timeMin", "time_min", "startTime", "start_time", "start_date", "start", "from"];
const END_KEYS = ["timeMax", "time_max", "endTime", "end_time", "end_date", "end", "to"];
const COUNT_KEYS = ["maxResults", "max_results", "pageSize", "page_size"];
const EXPAND_KEYS = ["singleEvents", "single_events"];
const ORDER_KEYS = ["orderBy", "order_by"];
const LIST_EVENTS_NAME = /^(list|get|search|find)[_-]?events?$|^events?[_-]?(list|search)$|list.*events?/i;

const propertiesOf = (tool: McpTool): Record<string, unknown> => {
  const properties = tool.inputSchema?.properties;
  return typeof properties === "object" && properties !== null && !Array.isArray(properties) ? properties : {};
};
const firstKey = (properties: Record<string, unknown>, keys: readonly string[]): string | undefined => keys.find((key) => key in properties);

/** The tool that lists events in a time range, whatever the server calls it. */
export function pickListEventsTool(tools: readonly McpTool[]): McpTool | undefined {
  return tools.find((tool) => tool.name === "list_events") ?? tools.find((tool) => LIST_EVENTS_NAME.test(tool.name));
}

const pad = (value: number): string => String(value).padStart(2, "0");
/** Google's calendar server wants local times with no offset and no trailing Z, and resolves them in the user's own time zone. */
export function toLocalDateTime(instant: string): string {
  const date = new Date(instant);
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

/** Fills the tool's own argument names for "events between from and to on the main calendar"; null when it has no time range to fill. */
export function buildListEventsArgs(tool: McpTool, range: { from: string; to: string }): Record<string, JsonValue> | null {
  const properties = propertiesOf(tool);
  const start = firstKey(properties, START_KEYS);
  const end = firstKey(properties, END_KEYS);
  if (!start || !end) return null;
  const args: Record<string, JsonValue> = { [start]: toLocalDateTime(range.from), [end]: toLocalDateTime(range.to) };
  const set = (keys: readonly string[], value: JsonValue): void => { const key = firstKey(properties, keys); if (key) args[key] = value; };
  set(EXPAND_KEYS, true);
  set(ORDER_KEYS, "startTime");
  set(COUNT_KEYS, 100);
  return args;
}

export const googleCalendarProvider: CalendarProvider = {
  id: "google-calendar",
  matches: (connector) => { try { return new URL(connector.url).host === GOOGLE_CALENDAR_HOST; } catch { return false; } },
  async events(connector, range, call) {
    const tool = pickListEventsTool(connector.tools);
    const args = tool ? buildListEventsArgs(tool, range) : null;
    if (!tool || !args) throw new Error("Nora could not find a way to read events from this calendar.");
    const result = await call(tool.name, args);
    if (result.isError) throw new Error(result.content.find((part) => part.text)?.text ?? "The calendar could not be read.");
    const events = parseCalendarEvents(result);
    if (!events) throw new Error(`The calendar answered in a form Nora does not understand (${describeCalendarReply(result)}).`);
    return events;
  }
};
