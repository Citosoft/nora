/** How one grained gradient looks: its four colours from background to brightest, and a seed that moves the pattern. */
export type GrainLook = {
  readonly colors: readonly (readonly [number, number, number])[];
  readonly grain: number;
  readonly seed: number;
};

export type DrawGrain = (look: GrainLook, time: number) => void;

export type GrainProps = {
  readonly className: string;
  readonly grain: number;
  readonly seed: number;
};
