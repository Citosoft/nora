import * as Haptics from "expo-haptics";
import type { HapticFeedback } from "@/types/platform.types";

/** Vibration is a nicety: devices without it (or with it turned off) must never surface an error. */
const quietly = (feedback: Promise<void>): void => { feedback.catch(() => undefined); };

export const haptics: HapticFeedback = {
  select: () => quietly(Haptics.selectionAsync()),
  send: () => quietly(Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)),
  success: () => quietly(Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)),
  warning: () => quietly(Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning))
};
