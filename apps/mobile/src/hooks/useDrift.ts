import { useEffect, useRef } from "react";
import { Animated, Easing } from "react-native";
import { useNativeDriver } from "./useMountedTransition";
import { useReducedMotion } from "./useReducedMotion";

/** Slides something gently sideways and back by `distance` points, forever; still when the system asks for less motion. */
export function useDrift(distance: number, durationMs: number) {
  const reduced = useReducedMotion();
  const progress = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (reduced) return undefined;
    const move = (toValue: number) => Animated.timing(progress, { toValue, duration: durationMs, easing: Easing.inOut(Easing.sin), useNativeDriver });
    const loop = Animated.loop(Animated.sequence([move(1), move(0)]));
    loop.start();
    return () => { loop.stop(); progress.setValue(0); };
  }, [durationMs, progress, reduced]);
  return { transform: [{ translateX: progress.interpolate({ inputRange: [0, 1], outputRange: [-distance / 2, distance / 2] }) }] };
}
