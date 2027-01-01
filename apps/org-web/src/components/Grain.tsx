import { useRef } from "react";
import { useGrain } from "@/hooks/useGrain";
import type { GrainProps } from "@/types/grain.types";

/** The website's film-grained glow, as decoration behind its positioned parent's content. */
export function Grain({ className, grain, seed }: GrainProps) {
  const ref = useRef<HTMLCanvasElement>(null);
  useGrain(ref, grain, seed);
  return <canvas ref={ref} className={`grain ${className}`} aria-hidden="true" />;
}
