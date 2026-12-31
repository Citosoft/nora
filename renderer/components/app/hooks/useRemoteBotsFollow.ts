import { useEffect, useRef } from "react";
import type { RemoteHostThreads } from "@/components/app/types/remoteRuntimes.types";
import { useRemoteRuntimesStore } from "./useRemoteRuntimes";

/**
 * Keeps other computers' bots current while they are listed. A computer does not announce changes to its bots, so
 * they are read when the list opens and after each reply there, which is when Nora may have made or changed one.
 */
export function useRemoteBotsFollow(remotes: readonly RemoteHostThreads[]): void {
  const { reload } = useRemoteRuntimesStore();
  const seen = useRef(new Map<string, string>());
  useEffect(() => {
    for (const { host: { runtime }, state } of remotes) {
      if (runtime.connection.status !== "online") continue;
      const finished = state.summaries.reduce((latest, { latestRun }) => latestRun?.state === "completed" && latestRun.updatedAt > latest ? latestRun.updatedAt : latest, "");
      if (seen.current.get(runtime.runtimeId) === finished) continue;
      seen.current.set(runtime.runtimeId, finished);
      reload(runtime.runtimeId);
    }
  }, [remotes, reload]);
}
