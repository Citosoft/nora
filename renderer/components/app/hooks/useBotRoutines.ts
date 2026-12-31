import { useCallback, useEffect, useState } from "react";
import type { BotRoutineRequest } from "@shared/ipc/types/botRoutineGateway.types";
import type { Routine, RoutineActivityStats, RoutineRun } from "@shared/types/bots/routines.types";
import type { BotRoutinesState } from "@/components/app/types/botRoutines.types";
import { readIpcErrorMessage } from "@/components/app/logic/ipcErrorMessage";
import { useRemoteHost } from "./useRemoteHost";
import { useRoutineSource } from "./useRoutineSource";

/** A bot's routines and recent runs on the computer that has the bot; it reloads whenever they may have changed, including after scheduled runs. */
export function useBotRoutines(botId: string): BotRoutinesState {
  const source = useRoutineSource();
  const remote = useRemoteHost();
  const connected = !remote || remote.connection.status === "online";
  const [routines, setRoutines] = useState<readonly Routine[]>([]);
  const [runs, setRuns] = useState<readonly RoutineRun[]>([]);
  const [stats, setStats] = useState<RoutineActivityStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const load = useCallback(async (request: BotRoutineRequest): Promise<void> => {
    const list = await source.request(request);
    setRoutines(list.routines); setRuns(list.runs); setStats(list.stats ?? null); setLoadError(null);
  }, [source]);
  const run = useCallback(async (request: BotRoutineRequest): Promise<boolean> => {
    setBusy(true); setError(null);
    try { await load(request); return true; }
    catch (cause) { setError(readIpcErrorMessage(cause, "The routine could not be updated.")); return false; }
    finally { setBusy(false); }
  }, [load]);
  useEffect(() => {
    // Nothing can be read until it reconnects; what it last said stays on screen.
    if (!connected) { setLoading(false); return; }
    let current = true;
    const refresh = (): void => {
      void load({ kind: "list", botId }).catch((cause: unknown) => { if (current) setLoadError(readIpcErrorMessage(cause, "Routines could not be loaded.")); })
        .finally(() => { if (current) setLoading(false); });
    };
    setLoading(true); refresh();
    const unsubscribe = source.follow(botId, refresh);
    return () => { current = false; unsubscribe(); };
  }, [load, source, botId, connected]);
  return { routines, runs, stats, loading, busy, error: error ?? loadError,
    create: (routine) => run({ kind: "create", routine }),
    update: (id, routine) => run({ kind: "update", botId, id, routine }),
    setActive: (id, active) => run({ kind: "set-active", botId, id, active }),
    remove: (id) => run({ kind: "remove", botId, id }),
    runNow: (id) => run({ kind: "run-now", botId, id }) };
}
