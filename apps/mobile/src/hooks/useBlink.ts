import { useEffect, useRef } from "react";
import { Animated, Easing } from "react-native";
import { useNativeDriver } from "./useMountedTransition";
import { useReducedMotion } from "./useReducedMotion";

const restMs = 3_400;
const closeMs = 90;
const openMs = 140;

/** Closes and opens a pair of eyes every few seconds; still when off or when the system asks for less motion. */
export function useBlink(active: boolean) {
  const reduced = useReducedMotion();
  const openness = useRef(new Animated.Value(1)).current;
  const blinking = active && !reduced;
  useEffect(() => {
    if (!blinking) return undefined;
    const move = (toValue: number, duration: number) => Animated.timing(openness, { toValue, duration, easing: Easing.inOut(Easing.quad), useNativeDriver });
    const loop = Animated.loop(Animated.sequence([Animated.delay(restMs), move(0.15, closeMs), move(1, openMs)]));
    loop.start();
    return () => { loop.stop(); openness.setValue(1); };
  }, [blinking, openness]);
  return blinking ? { transform: [{ scaleY: openness }] } : null;
}
