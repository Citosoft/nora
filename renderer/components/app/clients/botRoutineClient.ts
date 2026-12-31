import type { BotRoutineBridge } from "@shared/ipc/types/botRoutineGateway.types";
import type { RoutineSource } from "@/components/app/types/routineSource.types";

const botRoutineClient: BotRoutineBridge = {
  request: (input) => window.nora.botRoutines.request(input),
  calendar: (range) => window.nora.botRoutines.calendar(range),
  onChanged: (listener) => window.nora.botRoutines.onChanged(listener)
};

/** This computer's routines; main announces every change, including scheduled runs nobody asked for in the window. */
export const localRoutineSource: RoutineSource = {
  request: botRoutineClient.request,
  calendar: botRoutineClient.calendar,
  follow: (botId, onChange) => botRoutineClient.onChanged((change) => { if (botId === null || change.botId === botId) onChange(); })
};
