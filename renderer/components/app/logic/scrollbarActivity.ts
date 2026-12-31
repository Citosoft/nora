import type {
  ScrollActivityDocumentLike,
  ScrollActivityElementLike,
  ScrollActivityObserverOptions
} from "@/components/app/types/scrollbarActivity.types";

export const SCROLL_ACTIVITY_IDLE_MS = 900;

function isScrollableActivityElement(target: EventTarget | null): target is EventTarget & ScrollActivityElementLike {
  if (!target || typeof target !== "object") {
    return false;
  }
  const candidate = target as Partial<ScrollActivityElementLike>;
  if (!candidate.dataset || typeof candidate.scrollHeight !== "number" || typeof candidate.clientHeight !== "number") {
    return false;
  }
  if (candidate.classList?.contains("scrollbar-none")) {
    return false;
  }
  const canScrollVertically = candidate.scrollHeight > candidate.clientHeight;
  const canScrollHorizontally =
    typeof candidate.scrollWidth === "number" &&
    typeof candidate.clientWidth === "number" &&
    candidate.scrollWidth > candidate.clientWidth;
  return canScrollVertically || canScrollHorizontally;
}

/**
 * Tracks actively scrolling containers via a single passive capture-phase scroll listener so
 * Windows and Linux scrollbars can stay nearly invisible at rest and reveal cleanly while scrolling.
 */
export function attachScrollActivityObserver(
  targetDocument: ScrollActivityDocumentLike | null = typeof document !== "undefined" ? document : null,
  options: ScrollActivityObserverOptions = {}
): () => void {
  if (!targetDocument) {
    return () => {};
  }

  const idleMs = options.idleMs ?? SCROLL_ACTIVITY_IDLE_MS;
  const setTimer = options.setTimer ?? ((callback, delayMs) => setTimeout(callback, delayMs));
  const clearTimer = options.clearTimer ?? ((handle) => clearTimeout(handle));
  const activeTimers = new Map<ScrollActivityElementLike, ReturnType<typeof setTimeout>>();

  const onScroll = (event: Event): void => {
    if (!isScrollableActivityElement(event.target)) {
      return;
    }

    const element = event.target;
    if (element.dataset.scrolling !== "true") {
      element.dataset.scrolling = "true";
    }

    const existingTimer = activeTimers.get(element);
    if (existingTimer !== undefined) {
      clearTimer(existingTimer);
    }

    const nextTimer = setTimer(() => {
      activeTimers.delete(element);
      delete element.dataset.scrolling;
    }, idleMs);
    activeTimers.set(element, nextTimer);
  };

  targetDocument.addEventListener("scroll", onScroll, { capture: true, passive: true });

  return () => {
    targetDocument.removeEventListener("scroll", onScroll, { capture: true });
    for (const [element, timer] of activeTimers.entries()) {
      clearTimer(timer);
      delete element.dataset.scrolling;
    }
    activeTimers.clear();
  };
}
