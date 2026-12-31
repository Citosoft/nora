import { useCallback, useLayoutEffect, useState, type RefObject } from "react";
import { DEFAULT_ROOT_FONT_SIZE_PX } from "@/components/app/constants/threadInsightsLayout";
import {
  createThreadInsightsVisibilityState,
  isCompactThreadInsightsWidth,
  isThreadInsightsExpanded,
  toggleThreadInsightsVisibility,
  updateThreadInsightsCompact
} from "@/components/app/logic/threadInsightsVisibility";
import type { ThreadInsightsVisibility, ThreadInsightsVisibilityState } from "@/components/app/types/threadInsights.types";

function readRootFontSizePx(): number {
  if (typeof document === "undefined" || typeof getComputedStyle !== "function") {
    return DEFAULT_ROOT_FONT_SIZE_PX;
  }
  const parsed = Number.parseFloat(getComputedStyle(document.documentElement).fontSize);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : DEFAULT_ROOT_FONT_SIZE_PX;
}

/**
 * Tracks whether the floating Thread details panel has enough inline room beside the thread
 * and its composer controls, auto-hiding in narrow containers while preserving manual dismissal
 * across resizes and allowing on-demand expansion while compact.
 */
export function useThreadInsightsVisibility(containerRef: RefObject<HTMLElement | null>): ThreadInsightsVisibility {
  const [state, setState] = useState<ThreadInsightsVisibilityState>(() => createThreadInsightsVisibilityState(false));

  useLayoutEffect(() => {
    const element = containerRef.current;
    if (!element) {
      return;
    }

    const measure = (): void => {
      const width = element.getBoundingClientRect().width;
      if (width <= 0) {
        return;
      }
      const compact = isCompactThreadInsightsWidth(width, readRootFontSizePx());
      setState((current) => updateThreadInsightsCompact(current, compact));
    };

    measure();

    const resizeObserver = typeof ResizeObserver === "function" ? new ResizeObserver(measure) : null;
    resizeObserver?.observe(element);

    // UI font size changes scale `rem` widths without resizing the container itself.
    const rootStyleObserver = typeof MutationObserver === "function" ? new MutationObserver(measure) : null;
    rootStyleObserver?.observe(document.documentElement, { attributes: true, attributeFilter: ["style"] });

    return () => {
      resizeObserver?.disconnect();
      rootStyleObserver?.disconnect();
    };
  }, [containerRef]);

  const toggle = useCallback(() => {
    setState(toggleThreadInsightsVisibility);
  }, []);

  return {
    expanded: isThreadInsightsExpanded(state),
    compact: state.compact,
    toggle
  };
}
