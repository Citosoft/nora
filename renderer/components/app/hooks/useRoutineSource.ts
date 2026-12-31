import { localRoutineSource } from "@/components/app/clients/botRoutineClient";
import type { RoutineSource } from "@/components/app/types/routineSource.types";
import { useRemoteHost } from "./useRemoteHost";
import { useRemoteRuntimesStore } from "./useRemoteRuntimes";

/** The routines of the computer the surrounding view acts on. */
export function useRoutineSource(): RoutineSource {
  const remote = useRemoteHost();
  const store = useRemoteRuntimesStore();
  return remote ? store.routines(remote.runtimeId) : localRoutineSource;
}
