import type { StyleProp, ViewStyle } from "react-native";

/** One soft light in the sunrise, placed in percentages of the area it fills. */
export interface SunriseGlow {
  id: string;
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  color: Readonly<Record<"light" | "dark", string>>;
  opacity: number;
  /** How far it drifts sideways and back, as a share of the field's width; negative starts to the left. */
  drift: number;
  driftMs: number;
}

export interface SunriseFieldProps {
  style?: StyleProp<ViewStyle>;
  /** Share of the height over which the colour melts into the page at the bottom. */
  bottomFade?: number;
  /** Multiplies the strength of the colour; lower it where text sits on top. */
  intensity?: number;
}
