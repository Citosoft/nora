import { Button } from "@/components/ui/button";
import {
  describeGlassIntensity,
  MAX_GLASS_INTENSITY,
  MIN_GLASS_INTENSITY,
  normalizeGlassIntensity
} from "@shared/appearance/glassIntensity";
import { useEffect, useRef, useState, type CSSProperties } from "react";

const SCALE_STOPS = [
  { value: 0, label: "Off" },
  { value: 25, label: "25%" },
  { value: 50, label: "50%" },
  { value: 75, label: "75%" },
  { value: 100, label: "100%" }
] as const;

export function GlassIntensityControl({
  value,
  onPreview,
  onCommit,
  hardwareAccelerationEnabled,
  restartRequired,
  onRestart
}: {
  value: number;
  onPreview: (intensity: number) => void;
  onCommit: (intensity: number) => void;
  hardwareAccelerationEnabled: boolean;
  restartRequired: boolean;
  onRestart: () => void;
}) {
  const persisted = normalizeGlassIntensity(value);
  const [draft, setDraft] = useState(persisted);
  const draftRef = useRef(draft);
  const persistedRef = useRef(persisted);
  const onCommitRef = useRef(onCommit);
  draftRef.current = draft;
  persistedRef.current = persisted;
  onCommitRef.current = onCommit;

  useEffect(() => {
    setDraft(persisted);
  }, [persisted]);

  useEffect(() => () => {
    if (draftRef.current !== persistedRef.current) {
      onCommitRef.current(draftRef.current);
    }
  }, []);

  const commitIfChanged = (nextValue: number) => {
    const normalized = normalizeGlassIntensity(nextValue);
    if (normalized !== persistedRef.current) {
      onCommit(normalized);
    }
  };

  const applyImmediate = (nextValue: number) => {
    const normalized = normalizeGlassIntensity(nextValue);
    setDraft(normalized);
    onPreview(normalized);
    commitIfChanged(normalized);
  };

  const sliderStyle = { "--range-progress": `${draft}%` } as CSSProperties;

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="font-medium text-foreground">{describeGlassIntensity(draft)}</span>
        <div className="flex items-center gap-2">
          {draft > 0 ? (
            <button
              type="button"
              onClick={() => applyImmediate(0)}
              className="text-muted-foreground transition hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-sm px-1"
            >
              Reset
            </button>
          ) : null}
          <span className="min-w-[3.25rem] rounded border border-border/70 bg-muted/60 px-1.5 py-0.5 text-center font-mono text-[11px] tabular-nums text-foreground">
            {draft}%
          </span>
        </div>
      </div>

      <input
        type="range"
        min={MIN_GLASS_INTENSITY}
        max={MAX_GLASS_INTENSITY}
        step={1}
        value={draft}
        aria-label="Glass transparency intensity"
        aria-valuetext={`${draft}% (${describeGlassIntensity(draft)})`}
        className="glass-range-slider w-full"
        style={sliderStyle}
        onChange={(event) => {
          const next = normalizeGlassIntensity(Number(event.target.value));
          setDraft(next);
          onPreview(next);
        }}
        onPointerUp={() => commitIfChanged(draftRef.current)}
        onKeyUp={() => commitIfChanged(draftRef.current)}
        onBlur={() => commitIfChanged(draftRef.current)}
      />

      <div className="flex items-center justify-between text-[11px] text-muted-foreground">
        {SCALE_STOPS.map((stop) => (
          <button
            key={stop.value}
            type="button"
            onClick={() => applyImmediate(stop.value)}
            className={[
              "rounded-sm px-1 py-0.5 transition hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              draft === stop.value ? "font-medium text-foreground" : ""
            ].join(" ")}
          >
            {stop.label}
          </button>
        ))}
      </div>

      {!hardwareAccelerationEnabled && draft > 0 ? (
        <p className="text-xs leading-relaxed text-muted-foreground">
          Hardware acceleration is disabled in System settings, so OS window translucency is off and only in-app glass layers are active.
        </p>
      ) : null}

      {restartRequired && hardwareAccelerationEnabled ? (
        <div className="flex items-center justify-between gap-3 rounded-md border border-border/70 bg-muted/40 px-3 py-2">
          <p className="text-xs leading-relaxed text-muted-foreground">
            {draft > 0
              ? "Restart to enable see-through desktop transparency on Linux."
              : "Restart to restore an opaque desktop window on Linux."}
          </p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="shrink-0"
            onClick={() => {
              commitIfChanged(draftRef.current);
              onRestart();
            }}
          >
            Restart App
          </Button>
        </div>
      ) : null}
    </div>
  );
}
