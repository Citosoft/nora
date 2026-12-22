import { useEffect, useRef } from "react";
import { Animated, Easing } from "react-native";
import { useNativeDriver } from "./useMountedTransition";
import { useReducedMotion } from "./useReducedMotion";

/** A gentle side-to-side rock; still when idle or when the system asks for less motion. */
export function useRocking(active: boolean) {
  const reduced = useReducedMotion();
  const progress = useRef(new Animated.Value(0)).current;
  const moving = active && !reduced;
  useEffect(() => {
    if (!moving) return undefined;
    const step = (toValue: number, duration: number) => Animated.timing(progress, { toValue, duration, easing: Easing.inOut(Easing.sin), useNativeDriver });
    const loop = Animated.loop(Animated.sequence([step(1, 350), step(-1, 700), step(0, 350)]));
    loop.start();
    return () => { loop.stop(); progress.setValue(0); };
  }, [moving, progress]);
  return moving ? { transform: [{ rotate: progress.interpolate({ inputRange: [-1, 1], outputRange: ["-8deg", "8deg"] }) }] } : null;
}
