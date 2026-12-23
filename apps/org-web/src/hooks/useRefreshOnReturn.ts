import { useEffect } from "react";

/** Runs `refresh` when the tab is shown again, for lists other people change while it is in the background. */
export function useRefreshOnReturn(refresh: () => void): void {
  useEffect(() => {
    const onVisibility = (): void => { if (document.visibilityState === "visible") refresh(); };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, [refresh]);
}
