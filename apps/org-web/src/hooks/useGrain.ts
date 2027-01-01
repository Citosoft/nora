import { useEffect, type RefObject } from "react";
import { createGrain, hexChannels } from "@/logic/grain";

const FRAME_MS = 66;

/** Drifts a grained gradient in the `--grain-0` to `--grain-3` colours in scope, only while on screen, and still when motion is reduced. */
export function useGrain(ref: RefObject<HTMLCanvasElement | null>, grain: number, seed: number): void {
  useEffect(() => {
    const canvas = ref.current;
    const draw = canvas && createGrain(canvas);
    if (!canvas || !draw) return;
    const style = getComputedStyle(canvas);
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    const dark = window.matchMedia("(prefers-color-scheme: dark)");
    const readColors = () => [0, 1, 2, 3].map((index) => hexChannels(style.getPropertyValue(`--grain-${index}`)));
    let colors = readColors();
    let visible = false;
    let frame = 0;
    let last = 0;
    let time = 0;

    const paint = (): void => { if (visible) draw({ colors, grain, seed }, time); };
    const tick = (now: number): void => {
      frame = 0;
      if (!visible || reduced.matches) return;
      if (now - last > FRAME_MS) {
        time += Math.min(now - last, 100) / 1000;
        last = now;
        paint();
      }
      frame = requestAnimationFrame(tick);
    };
    const start = (): void => { if (frame === 0 && visible && !reduced.matches) frame = requestAnimationFrame(tick); };
    const recolor = (): void => { colors = readColors(); paint(); };

    const seen = new IntersectionObserver(([entry]) => {
      visible = entry?.isIntersecting ?? false;
      paint();
      start();
    });
    const resized = new ResizeObserver(paint);
    seen.observe(canvas);
    resized.observe(canvas);
    reduced.addEventListener("change", start);
    dark.addEventListener("change", recolor);
    return () => {
      seen.disconnect();
      resized.disconnect();
      reduced.removeEventListener("change", start);
      dark.removeEventListener("change", recolor);
      cancelAnimationFrame(frame);
    };
  }, [ref, grain, seed]);
}
