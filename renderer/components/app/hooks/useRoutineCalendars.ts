import { useCallback, useEffect, useMemo, useState } from "react";
import { readIpcErrorMessage } from "@/components/app/logic/ipcErrorMessage";
import type { RoutineCalendarReading, RoutineCalendarSpan, RoutineCalendarsState } from "@/components/app/types/routineCalendar.types";
import type { RoutineComputer, RoutineSource } from "@/components/app/types/routineSource.types";
import { useStableList } from "./useStableList";

const UNREAD: RoutineCalendarReading = { calendar: null, loading: true, error: null };

/** Each computer's routines and runs in the visible range; they reload when the range moves, a computer connects or a routine changes. */
export function useRoutineCalendars({ from, to }: Pick<RoutineCalendarSpan, "from" | "to">, computers: readonly RoutineComputer[]): RoutineCalendarsState {
  const [readings, setReadings] = useState<ReadonlyMap<RoutineSource, RoutineCalendarReading>>(new Map());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const sources = useStableList(computers.flatMap(({ source, readable }) => readable ? [source] : []));
  useEffect(() => {
    let current = true;
    const patch = (source: RoutineSource, change: Partial<RoutineCalendarReading>): void => {
      if (current) setReadings((known) => new Map(known).set(source, { ...(known.get(source) ?? UNREAD), ...change }));
    };
    const stops = sources.map((source) => {
      const load = (): void => {
        source.calendar({ from, to }).then((calendar) => patch(source, { calendar, loading: false, error: null }),
          (cause: unknown) => patch(source, { loading: false, error: readIpcErrorMessage(cause, "The routine calendar could not be loaded.") }));
      };
      patch(source, { loading: true });
      load();
      return source.follow(null, load);
    });
    return () => { current = false; for (const stop of stops) stop(); };
  }, [from, to, sources]);
  // Changes come back through `follow`, which reloads the range.
  const act = useCallback<RoutineCalendarsState["act"]>(async (source, request) => {
    setBusy(true); setError(null);
    try { await source.request(request); }
    catch (cause) { setError(readIpcErrorMessage(cause, "The routine could not be updated.")); }
    finally { setBusy(false); }
  }, []);
  const calendars = useMemo(() => computers.map((entry) => {
    const reading = readings.get(entry.source) ?? UNREAD;
    // One that cannot be read keeps showing what it last said.
    return { ...entry, ...reading, ...(entry.readable ? {} : { loading: false, error: null }) };
  }), [computers, readings]);
  return { calendars, busy, error, act };
}
