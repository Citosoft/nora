import { useEffect, useState } from "react";

/**
 * Lags a sidebar's `collapsed` flag on the way shut so its expanded content stays rendered
 * while the track animates closed, then swaps to the collapsed layout once the slide ends.
 * Opening is immediate so the expanded content slides in. Reduced-motion users skip the lag.
 */
export function useSettledCollapse(collapsed: boolean, durationMs: number): boolean {
  const [settledCollapsed, setSettledCollapsed] = useState(collapsed);

  useEffect(() => {
    if (!collapsed) {
      setSettledCollapsed(false);
      return;
    }
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setSettledCollapsed(true);
      return;
    }
    const timeoutId = window.setTimeout(() => setSettledCollapsed(true), durationMs);
    return () => window.clearTimeout(timeoutId);
  }, [collapsed, durationMs]);

  // Report expansion in the same render the flag flips so content never lags behind an opening track.
  return collapsed ? settledCollapsed : false;
}
