import type { BotRoutineRequest } from "@shared/ipc/types/botRoutineGateway.types";
import type { RoutineCalendar, RoutineCalendarRange, RoutineList } from "@shared/types/bots/routines.types";
import type { ComputerRoutinesRequest, ComputerRoutinesResponse } from "@shared/types/remote-access/botRoutines.types";
import type { BotComputer } from "./botList.types";

/** The routines that run on one computer, this one or another. */
export interface RoutineSource {
  /** Lists or changes a bot's routines and answers with them afterwards; rejects with a message for the user. */
  request(input: BotRoutineRequest): Promise<RoutineList>;
  /** Every bot's routines and their runs in the range. */
  calendar(range: RoutineCalendarRange): Promise<RoutineCalendar>;
  /** Calls back when the bot's routines or runs may have changed, or any bot's for null; returns a stop function. */
  follow(botId: string | null, onChange: () => void): () => void;
}
export interface RemoteRoutineSourceDeps {
  request(input: ComputerRoutinesRequest): Promise<ComputerRoutinesResponse>;
  /** Calls back every so often until stopped. */
  repeat(callback: () => void): () => void;
}
/** A computer's routines as the calendar reads them. */
export interface RoutineComputer {
  computer: BotComputer;
  source: RoutineSource;
  /** False while they cannot be read: it is not connected, or its Nora is too old. */
  readable: boolean;
  /** Why they cannot be read, for the user; null when they can, or while it is still connecting. */
  problem: string | null;
}
