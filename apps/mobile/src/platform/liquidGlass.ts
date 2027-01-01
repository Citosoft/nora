import { isGlassEffectAPIAvailable, isLiquidGlassAvailable } from "expo-glass-effect";

/** Whether this device draws Apple's Liquid Glass (iOS 26 and later). Always false on Android and the web; some iOS 26 betas lack the API. */
export const liquidGlass = isLiquidGlassAvailable() && isGlassEffectAPIAvailable();
