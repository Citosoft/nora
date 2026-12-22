import { useCallback, useRef, useState } from "react";
import { Platform, type FlatList, type LayoutChangeEvent, type NativeScrollEvent, type NativeSyntheticEvent, type ViewStyle } from "react-native";
import type { TimelineEntry } from "@/types/conversationState.types";

const nearBottomPx = 120;
const nearTopPx = 400;

/**
 * Native lists hold their position by themselves when rows are added above. Browsers don't agree on it, so there the offset is
 * corrected by hand, which needs true heights: every loaded row is rendered, and Chrome's own correction is turned off.
 */
const platformProps = Platform.OS === "web"
  ? { style: { overflowAnchor: "none" } as ViewStyle, disableVirtualization: true, initialNumToRender: 10_000, maxToRenderPerBatch: 10_000 }
  : { maintainVisibleContentPosition: { minIndexForVisible: 0 } };

/**
 * A chat's scrolling: it opens at, and follows, the newest message until the reader scrolls up, and fetches older messages as
 * they near the top without moving what they are reading.
 */
export function useChatScroll(loadOlder: (() => void) | null) {
  const list = useRef<FlatList<TimelineEntry>>(null);
  const atBottom = useRef(true);
  const [away, setAway] = useState(false);
  /** The list renders at the top before its first jump to the end; that must not count as asking for older messages. */
  const settled = useRef(false);
  const offset = useRef(0);
  const height = useRef(0);
  const viewport = useRef(0);
  /** The height at the last size change; scroll events may already report the new one. */
  const contentHeight = useRef(0);
  const beforeOlder = useRef<number | null>(null);

  /** From measured heights, because a list's own scrollToEnd leaves out its padding and gaps and stops short. */
  const scrollToLatest = useCallback((animated: boolean) => {
    list.current?.scrollToOffset({ offset: Math.max(0, height.current - viewport.current), animated });
  }, []);

  const onScroll = useCallback((event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const { contentOffset, contentSize, layoutMeasurement } = event.nativeEvent;
    const movedUp = contentOffset.y < offset.current;
    offset.current = contentOffset.y;
    height.current = contentSize.height;
    viewport.current = layoutMeasurement.height;
    // Only moving up stops following: new content, or our own animation on its way down, is not the reader leaving.
    if (contentSize.height - (contentOffset.y + layoutMeasurement.height) < nearBottomPx) atBottom.current = true;
    else if (movedUp) atBottom.current = false;
    setAway(!atBottom.current);
    if (atBottom.current) settled.current = true;
    else if (loadOlder && settled.current && beforeOlder.current === null && contentOffset.y < nearTopPx) {
      beforeOlder.current = contentSize.height;
      loadOlder();
    }
  }, [loadOlder]);
  const onContentSizeChange = useCallback((_width: number, next: number) => {
    const grown = next - contentHeight.current;
    contentHeight.current = next;
    height.current = next;
    if (atBottom.current) scrollToLatest(false);
    else if (Platform.OS === "web" && beforeOlder.current !== null) {
      offset.current += grown;
      list.current?.scrollToOffset({ offset: offset.current, animated: false });
    }
  }, [scrollToLatest]);
  const onLayout = useCallback((event: LayoutChangeEvent) => {
    viewport.current = event.nativeEvent.layout.height;
    if (atBottom.current) scrollToLatest(false);
  }, [scrollToLatest]);
  /** Call once a page of older messages has arrived (or failed), so nearing the top can ask again. */
  const olderSettled = useCallback(() => { beforeOlder.current = null; }, []);
  const toLatest = useCallback((animated: boolean) => {
    atBottom.current = true;
    setAway(false);
    scrollToLatest(animated);
  }, [scrollToLatest]);
  return { list, away, toLatest, olderSettled, listProps: { ...platformProps, onScroll, onContentSizeChange, onLayout, scrollEventThrottle: 64 } };
}
