import type { z } from "zod";
import type { calendarReplySchema } from "@shared/calendar/gateway";
import type { CalendarDay, CalendarRange } from "@shared/types/calendar/calendar.types";

export type CalendarReply = z.infer<typeof calendarReplySchema>;
export interface CalendarBridge {
  /** The events in the range from the calendar connected to the workspace, or why there are none to show. */
  day(range: CalendarRange): Promise<CalendarDay>;
}
