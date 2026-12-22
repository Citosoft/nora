import type { ShareText } from "@/types/platform.types";

/** The browser's share sheet, where there is one; dismissing it rejects, which is not an error. */
export const shareText: ShareText | null = typeof navigator !== "undefined" && typeof navigator.share === "function"
  ? async (text) => { await navigator.share({ text }).catch(() => undefined); }
  : null;
