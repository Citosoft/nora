import { THREAD_BACKDROP_LOOK } from "@/components/app/logic/dotTerrain";
import { DotTerrain } from "@/components/app/shared/DotTerrain";
import type { ThreadBackdropProps } from "@/components/app/types/dotTerrain.types";

/** The pixel terrain behind a thread, softened so the greeting, messages and composer stay readable; it drifts only while the thread works. */
export function ThreadBackdrop({ variant, working }: ThreadBackdropProps) {
  const { intensity, glowIntensity, clearing } = THREAD_BACKDROP_LOOK[variant];
  return <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
    <DotTerrain className="size-full" intensity={intensity} glowIntensity={glowIntensity} clearing={clearing} drifting={working} />
  </div>;
}
