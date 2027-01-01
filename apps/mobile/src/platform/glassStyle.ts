import type { ViewStyle } from "react-native";

/** Android, and iPhones without Liquid Glass: the surface's own fill, with nothing blurred behind it. */
export const glassStyle: ViewStyle = { overflow: "hidden" };
export const glassBlurs = false;
