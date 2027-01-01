import type { ReactNode } from "react";
import type { AccessibilityState, StyleProp, ViewProps, ViewStyle } from "react-native";

export interface GlassProps extends Omit<ViewProps, "style"> {
  children?: ReactNode;
  /** Shape and layout. Leave the background out: the glass provides it. */
  style?: StyleProp<ViewStyle>;
  /** Colours the glass, for a screen's main action. */
  tint?: string;
  /** Background where there is no Liquid Glass; `tint` takes its place when set. */
  fill?: string;
  /** Holds text over scrolling content, so it is solid on devices that cannot blur what is behind it. */
  readable?: boolean;
  /** Liquid Glass swells and shimmers under a finger. Set it once: iOS ignores later changes. */
  interactive?: boolean;
}

export interface GlassButtonProps extends Pick<GlassProps, "children" | "style" | "tint" | "fill"> {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  hint?: string;
  state?: AccessibilityState;
  /** Layout of the touch target around the glass. */
  outerStyle?: StyleProp<ViewStyle>;
}
