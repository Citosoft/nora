import { useEffect, useRef } from "react";
import { Animated, Easing } from "react-native";
import { useNativeDriver } from "./useMountedTransition";
import { useReducedMotion } from "./useReducedMotion";

const enterMs = 460;

/** Grows artwork in once when it mounts; it is simply there when off or when the system asks for less motion. */
export function useEntrance(active: boolean) {
  const reduced = useReducedMotion();
  const entering = active && !reduced;
  const progress = useRef(new Animated.Value(active ? 0 : 1)).current;
  useEffect(() => {
    if (!entering) {
      progress.setValue(1);
      return undefined;
    }
    const animation = Animated.timing(progress, { toValue: 1, duration: enterMs, easing: Easing.bezier(0.2, 0.8, 0.2, 1), useNativeDriver });
    animation.start();
    return () => animation.stop();
  }, [entering, progress]);
  return { opacity: progress, transform: [{ scale: progress.interpolate({ inputRange: [0, 1], outputRange: [0.7, 1] }) }] };
}
