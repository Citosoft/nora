import type { z } from "zod";
import type { calendarDaySchema, calendarEventSchema, calendarRangeSchema } from "@shared/calendar/contracts";

export type CalendarEvent = z.infer<typeof calendarEventSchema>;
export type CalendarDay = z.infer<typeof calendarDaySchema>;
export type CalendarRange = z.infer<typeof calendarRangeSchema>;
