import { ThinkingOrb, type ThinkingOrbProps } from "thinking-orbs";
import { usePaneVisible } from "@/components/app/hooks/usePaneVisible";

/**
 * The orb pauses itself off screen via IntersectionObserver, but hidden tab panes stay laid out
 * (opacity/visibility only), so it would keep animating there. Pane visibility freezes it instead.
 */
export function PaneAwareThinkingOrb({ paused, ...props }: ThinkingOrbProps) {
  const paneVisible = usePaneVisible();
  return <ThinkingOrb {...props} paused={paused || !paneVisible} />;
}
