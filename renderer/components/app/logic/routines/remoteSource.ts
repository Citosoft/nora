import type { RemoteRoutineSourceDeps, RoutineSource } from "@/components/app/types/routineSource.types";

const INCOMPATIBLE = "Nora returned an incompatible response for this computer's routines.";

/** Another computer's routines. Computers do not announce routine changes, so they are read again after each change made here and every so often while followed. */
export function createRemoteRoutineSource({ request, repeat }: RemoteRoutineSourceDeps): RoutineSource {
  const followers = new Set<{ botId: string | null; onChange: () => void }>();
  let stopRepeating: (() => void) | null = null;
  return {
    async request(input) {
      const response = await request(input);
      if (response.kind !== "list") throw new Error(INCOMPATIBLE);
      if (input.kind !== "list") {
        const changed = input.kind === "create" ? input.routine.botId : input.botId;
        for (const { botId, onChange } of [...followers]) if (botId === null || botId === changed) onChange();
      }
      return response.list;
    },
    async calendar(range) {
      const response = await request({ kind: "calendar", range });
      if (response.kind !== "calendar") throw new Error(INCOMPATIBLE);
      return response.calendar;
    },
    follow(botId, onChange) {
      const follower = { botId, onChange };
      followers.add(follower);
      stopRepeating ??= repeat(() => { for (const entry of [...followers]) entry.onChange(); });
      return () => {
        followers.delete(follower);
        if (followers.size) return;
        stopRepeating?.();
        stopRepeating = null;
      };
    }
  };
}
