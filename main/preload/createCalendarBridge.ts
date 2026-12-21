import { calendarChannel, calendarReplySchema } from "@shared/calendar/gateway";
import type { CalendarBridge } from "@shared/ipc/types/calendarGateway.types";
import { invokeIpc } from "./invokeIpc";

export function createCalendarBridge(): CalendarBridge {
  return {
    async day(range) {
      const reply = calendarReplySchema.safeParse(await invokeIpc(calendarChannel, range));
      if (!reply.success) throw new Error("Nora returned an incompatible response for the calendar");
      if (!reply.data.ok) throw new Error(reply.data.message);
      return reply.data.day;
    }
  };
}
