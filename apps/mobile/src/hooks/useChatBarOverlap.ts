import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { ConnectedRuntime } from "@/types/connectedRuntime.types";
import { layout } from "@/theme/tokens";
import { connectionNotice } from "@/state/connectionNotice";

/**
 * How far a chat's scrolling content reaches up behind the top bar, so it shows through the bar's glass. Raise the scroll view by
 * this much and pad its content by the same, and nothing moves. Zero while a notice sits between the two.
 */
export function useChatBarOverlap(runtime: Pick<ConnectedRuntime, "snapshot" | "name">, noticeShown = false): number {
  const insets = useSafeAreaInsets();
  return noticeShown || connectionNotice(runtime.snapshot, runtime.name) ? 0 : insets.top + layout.chatBarHeight;
}
