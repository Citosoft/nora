import { useEffect, useRef } from "react";
import { Animated, View } from "react-native";
import type { SwitchIndicatorProps } from "@/types/listUi.types";
import { useTheme } from "@/hooks/useTheme";

const TRACK = { width: 51, height: 31 } as const;
const INSET = 2;
const THUMB = TRACK.height - INSET * 2;

/** An iOS-style switch for browsers. Purely visual: the row around it takes the press and announces the state. */
export function SwitchIndicator({ on }: SwitchIndicatorProps) {
  const { colors } = useTheme();
  const position = useRef(new Animated.Value(on ? 1 : 0)).current;
  useEffect(() => {
    const animation = Animated.timing(position, { toValue: on ? 1 : 0, duration: 180, useNativeDriver: false });
    animation.start();
    return () => animation.stop();
  }, [on, position]);
  const backgroundColor = position.interpolate({ inputRange: [0, 1], outputRange: [colors.separator, colors.tones.success.solid] });
  const translateX = position.interpolate({ inputRange: [0, 1], outputRange: [0, TRACK.width - THUMB - INSET * 2] });
  return (
    <View aria-hidden pointerEvents="none">
      <Animated.View style={{ ...TRACK, borderRadius: TRACK.height / 2, padding: INSET, backgroundColor }}>
        <Animated.View style={{ width: THUMB, height: THUMB, borderRadius: THUMB / 2, backgroundColor: "#FFFFFF", boxShadow: "0 1px 3px rgba(0, 0, 0, 0.2)", transform: [{ translateX }] }} />
      </Animated.View>
    </View>
  );
}
