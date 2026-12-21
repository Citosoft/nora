import { useEffect, useState } from "react";
import { calendarClient } from "@/components/app/clients/calendarClient";
import { readIpcErrorMessage } from "@/components/app/logic/ipcErrorMessage";
import type { CalendarDayState } from "@/components/app/types/work-home/todayAgenda.types";

const REFRESH_MS = 5 * 60_000;

/**
 * The connected calendar's events for a range, refreshed every few minutes and when the window regains focus.
 * Connectors are resolved through a workspace, so with none (null) there is nothing to read and the calendar counts as not connected.
 */
export function useCalendarDay(workspaceId: string | null, range: { from: string; to: string }): CalendarDayState {
  const { from, to } = range;
  const [state, setState] = useState<CalendarDayState>({ status: "loading" });
  useEffect(() => {
    if (!workspaceId) { setState({ status: "not-connected" }); return undefined; }
    let current = true;
    const load = (): void => {
      void calendarClient.day({ workspaceId, from, to })
        .then((day) => { if (current) setState(day); })
        .catch((cause: unknown) => { if (current) setState({ status: "error", message: readIpcErrorMessage(cause, "The calendar could not be loaded.") }); });
    };
    setState({ status: "loading" }); load();
    const timer = window.setInterval(load, REFRESH_MS);
    window.addEventListener("focus", load);
    return () => { current = false; window.clearInterval(timer); window.removeEventListener("focus", load); };
  }, [workspaceId, from, to]);
  return state;
}
