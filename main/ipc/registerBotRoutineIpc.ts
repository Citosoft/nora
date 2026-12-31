import { botRoutineReplySchema, botRoutineRequestSchema, botRoutinesChannel, routineCalendarChannel, routineCalendarReplySchema, routineCalendarRequestSchema } from "@shared/bots/routines/gateway";
import { applyRoutineRequest } from "@main/bots/routines/requests";
import type { BotRoutineIpcDeps } from "@main/types/bots/routines.types";

/** The window lists and edits bots' routines and reads the routine calendar here; the scheduler in main decides when they run. */
export function registerBotRoutineIpc(deps: BotRoutineIpcDeps): () => void {
  deps.ipc.handle(botRoutinesChannel, async (event, input) => {
    if (!deps.isAllowedSender(event)) return { ok: false, message: "This window cannot access bot routines" };
    const parsed = botRoutineRequestSchema.safeParse(input);
    if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? "This routine is not valid" };
    try { return botRoutineReplySchema.parse({ ok: true, list: applyRoutineRequest(deps.routines, parsed.data) }); }
    catch (error) { return { ok: false, message: error instanceof Error ? error.message : "The routine could not be saved" }; }
  });
  deps.ipc.handle(routineCalendarChannel, async (event, input) => {
    if (!deps.isAllowedSender(event)) return { ok: false, message: "This window cannot access bot routines" };
    const parsed = routineCalendarRequestSchema.safeParse(input);
    if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? "This calendar range is not valid" };
    try { return routineCalendarReplySchema.parse({ ok: true, calendar: deps.routines.calendar(parsed.data) }); }
    catch (error) { return { ok: false, message: error instanceof Error ? error.message : "The routine calendar could not be read" }; }
  });
  return () => { deps.ipc.removeHandler(botRoutinesChannel); deps.ipc.removeHandler(routineCalendarChannel); };
}
