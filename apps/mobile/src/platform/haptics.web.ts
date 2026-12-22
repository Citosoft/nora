import type { HapticFeedback } from "@/types/platform.types";

const none = (): void => undefined;

/** Browsers have no comparable feedback. */
export const haptics: HapticFeedback = { select: none, send: none, success: none, warning: none };
