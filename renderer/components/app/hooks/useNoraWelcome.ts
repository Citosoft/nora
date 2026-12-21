import { useEffect, useRef } from "react";
import { useNativeRuntimePorts } from "@/components/app/hooks/useNativeRuntimePorts";

/**
 * Asks main to have Nora greet the user the first time the app is ready. Main owns the decision (the saved "welcomed" time, a usable
 * runtime and the Personal workspace) and treats the request as a no-op otherwise, so this only needs to avoid repeating itself
 * within a session; a failed or skipped attempt is retried on the next launch.
 */
export function useNoraWelcome(ready: boolean): void {
  const { boot, request } = useNativeRuntimePorts();
  const asked = useRef(false);
  const pending = ready && !boot.personalization.noraWelcomedAt && boot.providers.length > 0;
  useEffect(() => {
    if (!pending || asked.current) return;
    asked.current = true;
    void request({ kind: "welcome-nora" }).catch(() => { /* The chat simply starts without a greeting. */ });
  }, [pending, request]);
}
