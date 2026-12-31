import { useEffect } from "react";

const REFRESH_MS = 10_000;

/** Runs a memoized read now, whenever the window is returned to, and every few seconds while its view is on screen. */
export function useRefreshWhileShown(refresh: (() => void) | null): void {
  useEffect(() => {
    if (!refresh) return;
    const refreshVisible = (): void => { if (!document.hidden) refresh(); };
    refresh();
    const timer = window.setInterval(refreshVisible, REFRESH_MS);
    window.addEventListener("focus", refreshVisible);
    return () => { window.clearInterval(timer); window.removeEventListener("focus", refreshVisible); };
  }, [refresh]);
}
