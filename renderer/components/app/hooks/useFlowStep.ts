import { useEffect, useState } from "react";

const REDUCED_MOTION = "(prefers-reduced-motion: reduce)";

/**
 * Walks through `durations` in a loop and returns the current step. With reduced motion it stays on the last step,
 * so the diagram is shown complete and still.
 */
export function useFlowStep(durations: readonly number[]): number {
  const last = durations.length - 1;
  const [step, setStep] = useState(0);
  useEffect(() => {
    const query = window.matchMedia(REDUCED_MOTION);
    if (query.matches) { setStep(last); return; }
    let timer: ReturnType<typeof setTimeout>;
    const advance = (current: number) => {
      timer = setTimeout(() => {
        const next = current === last ? 0 : current + 1;
        setStep(next);
        advance(next);
      }, durations[current]);
    };
    setStep(0);
    advance(0);
    return () => clearTimeout(timer);
  }, [durations, last]);
  return step;
}
