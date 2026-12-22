import { useEffect, useRef, useState } from "react";
import { Animated, Easing, Platform } from "react-native";
import type { MountedTransition } from "@/types/navigationUi.types";

export const useNativeDriver = Platform.OS !== "web";

/** Progress from 0 to 1 for an overlay that slides in, and stays mounted until it has slid out again. */
export function useMountedTransition(visible: boolean, enterMs: number, exitMs: number): MountedTransition {
  const progress = useRef(new Animated.Value(0)).current;
  const [mounted, setMounted] = useState(visible);
  useEffect(() => {
    if (visible) {
      setMounted(true);
      Animated.timing(progress, { toValue: 1, duration: enterMs, easing: Easing.out(Easing.cubic), useNativeDriver }).start();
    } else {
      Animated.timing(progress, { toValue: 0, duration: exitMs, easing: Easing.in(Easing.cubic), useNativeDriver })
        .start(({ finished }) => { if (finished) setMounted(false); });
    }
  }, [enterMs, exitMs, progress, visible]);
  return { mounted, progress };
}
