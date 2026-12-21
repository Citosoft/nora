import type { CalendarBridge } from "@shared/ipc/types/calendarGateway.types";

export const calendarClient: CalendarBridge = {
  day: (range) => window.nora.calendar.day(range)
};
