import { useEffect, useState } from "react";
import { usePaneVisible } from "@/components/app/hooks/usePaneVisible";

export function useTurnClock(running: boolean): number {
  const [now, setNow] = useState(Date.now);
  // Hidden tab panes stay mounted, so only tick while the pane is on screen; it catches up when shown.
  const paneVisible = usePaneVisible();
  const ticking = running && paneVisible;
  useEffect(() => {
    if (!ticking) return;
    setNow(Date.now());
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [ticking]);
  return now;
}
