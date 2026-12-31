import { useMemo } from "react";
import { localRoutineSource } from "@/components/app/clients/botRoutineClient";
import { botComputer, THIS_COMPUTER } from "@/components/app/logic/bot-list/computerBots";
import { routinesProblem } from "@/components/app/logic/routines/computers";
import type { RoutineComputer } from "@/components/app/types/routineSource.types";
import { useRemoteRuntimes, useRemoteRuntimesStore } from "./useRemoteRuntimes";

export const OWN_ROUTINES: readonly RoutineComputer[] = [{ computer: THIS_COMPUTER, source: localRoutineSource, readable: true, problem: null }];

/** Every computer's routines, this one's first. */
export function useRoutineComputers(): readonly RoutineComputer[] {
  const { hosts } = useRemoteRuntimes();
  const store = useRemoteRuntimesStore();
  return useMemo(() => [...OWN_ROUTINES, ...hosts.map((host): RoutineComputer => {
    const problem = routinesProblem(host.runtime);
    return { computer: botComputer(host), source: store.routines(host.runtime.runtimeId), readable: !problem,
      problem: host.runtime.connection.status === "connecting" ? null : problem };
  })], [hosts, store]);
}
