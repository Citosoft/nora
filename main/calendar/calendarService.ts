import { ConnectorToolError } from "@main/connectors/toolError";
import type { CalendarDay, CalendarEvent, CalendarRange } from "@shared/types/calendar/calendar.types";
import type { Connector } from "@shared/types/connectors/connectors.types";
import type { CalendarProvider, CalendarService, CalendarServiceDeps } from "@main/types/calendar/calendar.types";

interface Candidate { connector: Connector; provider: CalendarProvider; }

/** Events that overlap the range, earliest first; a zero-length event counts when it starts inside it. */
export function eventsInRange(events: readonly CalendarEvent[], range: Pick<CalendarRange, "from" | "to">): CalendarEvent[] {
  const overlaps = (event: CalendarEvent): boolean => event.start < range.to && (event.end > range.from || event.start >= range.from);
  return events.filter(overlaps).sort((a, b) => a.start.localeCompare(b.start) || a.title.localeCompare(b.title));
}

/** Reads the calendar connected to a workspace through whichever provider recognises one of its connectors. */
export function createCalendarService({ connectors, providers }: CalendarServiceDeps): CalendarService {
  const candidatesFor = (workspaceId: string): Candidate[] => connectors.available({ workspaceId, botId: null }).flatMap((connector) => {
    const provider = connector.enabled ? providers.find((entry) => entry.matches(connector)) : undefined;
    return provider ? [{ connector, provider }] : [];
  });

  return {
    async day(range): Promise<CalendarDay> {
      const candidates = candidatesFor(range.workspaceId);
      // A connector that is signed out is only worth a prompt when no other calendar can answer.
      const target = candidates.find(({ connector }) => connector.status !== "needs-auth") ?? candidates[0];
      if (!target) return { status: "not-connected" };
      const { connector, provider } = target;
      if (connector.status === "needs-auth") return { status: "needs-sign-in", calendarName: connector.name };
      try {
        const events = await provider.events(connector, range, (tool, args) => connectors.call(connector.id, tool, args,
          { subject: { workspaceId: range.workspaceId, botId: null }, caller: { kind: "calendar" } }));
        return { status: "ready", calendarName: connector.name, events: eventsInRange(events, range).slice(0, 200) };
      } catch (error) {
        if (error instanceof ConnectorToolError && error.kind === "needs-auth") return { status: "needs-sign-in", calendarName: connector.name };
        return { status: "failed", calendarName: connector.name, message: error instanceof Error && error.message ? error.message : "The calendar could not be read." };
      }
    }
  };
}
