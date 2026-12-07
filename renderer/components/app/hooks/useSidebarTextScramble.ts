import { useEffect, type RefObject } from "react";
import {
  scrambleTextFrame,
  SIDEBAR_SCRAMBLE_IN_DURATION_MS,
  SIDEBAR_SCRAMBLE_OUT_DURATION_MS,
  SIDEBAR_SCRAMBLE_TICK_MS
} from "@/components/app/logic/workspace-navigation/textScramble";
import type { SidebarScrambleTextNode } from "@/components/app/types/sidebarNavigation.types";

const MAX_SCRAMBLED_NODES = 64;
const SKIPPED_TAGS = new Set(["INPUT", "TEXTAREA", "SCRIPT", "STYLE", "SVG"]);

function prefersReducedMotion(): boolean {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function collectScramblableTextNodes(root: HTMLElement): SidebarScrambleTextNode[] {
  const scopes = Array.from(root.querySelectorAll("[data-sidebar-preview-controls], [data-sidebar-preview-body]"));
  const collected: Text[] = [];

  for (const scope of scopes) {
    const walker = document.createTreeWalker(scope, NodeFilter.SHOW_TEXT);
    let current = walker.nextNode();
    while (current && collected.length < MAX_SCRAMBLED_NODES) {
      if (current instanceof Text) {
        const value = current.nodeValue ?? "";
        const parent = current.parentElement;
        if (
          value.trim().length > 0 &&
          parent &&
          !SKIPPED_TAGS.has(parent.tagName) &&
          !parent.classList.contains("sr-only") &&
          !parent.closest("[aria-hidden='true']")
        ) {
          collected.push(current);
        }
      }
      current = walker.nextNode();
    }
    if (collected.length >= MAX_SCRAMBLED_NODES) break;
  }

  const total = Math.max(1, collected.length - 1);
  return collected.map((node, index) => {
    const original = node.nodeValue ?? "";
    return {
      node,
      original,
      lastWritten: original,
      seed: index * 7 + original.length * 3 + 11,
      staggerRatio: (index / total) * 0.25
    };
  });
}

function restoreTextNodes(tracked: SidebarScrambleTextNode[]): void {
  for (const entry of tracked) {
    if (entry.node.isConnected && entry.node.nodeValue === entry.lastWritten) {
      entry.node.nodeValue = entry.original;
      entry.lastWritten = entry.original;
    }
  }
}

/**
 * Runs a React-safe character/glyph cipher scramble across visible labels inside the hover-previewed sidebar.
 * Automatically bails out on any individual text node that React updates mid-animation and always restores originals on cleanup.
 */
export function useSidebarTextScramble(
  containerRef: RefObject<HTMLDivElement | null>,
  renderedView: string | null,
  phase: "open" | "exiting"
): void {
  useEffect(() => {
    const root = containerRef.current;
    if (!root || !renderedView || prefersReducedMotion()) return;

    const tracked = collectScramblableTextNodes(root);
    if (tracked.length === 0) return;

    const direction = phase === "open" ? "in" : "out";
    const duration = direction === "in" ? SIDEBAR_SCRAMBLE_IN_DURATION_MS : SIDEBAR_SCRAMBLE_OUT_DURATION_MS;
    const startTime = performance.now();
    let lastTick = -1;
    let frameId = 0;

    const step = (now: number) => {
      const elapsed = now - startTime;
      const rawProgress = Math.min(1, elapsed / duration);
      const tick = Math.floor(elapsed / SIDEBAR_SCRAMBLE_TICK_MS);

      if (tick !== lastTick || rawProgress >= 1) {
        lastTick = tick;
        for (const entry of tracked) {
          if (!entry.node.isConnected || entry.node.nodeValue !== entry.lastWritten) {
            continue;
          }
          const localProgress = direction === "in"
            ? Math.max(0, Math.min(1, (rawProgress - entry.staggerRatio) / Math.max(0.1, 1 - entry.staggerRatio)))
            : rawProgress;
          const nextValue = scrambleTextFrame(entry.original, localProgress, direction, tick, entry.seed);
          if (nextValue !== entry.node.nodeValue) {
            entry.node.nodeValue = nextValue;
            entry.lastWritten = nextValue;
          }
        }
      }

      if (rawProgress < 1) {
        frameId = window.requestAnimationFrame(step);
      } else if (direction === "in") {
        restoreTextNodes(tracked);
      }
    };

    frameId = window.requestAnimationFrame(step);
    return () => {
      window.cancelAnimationFrame(frameId);
      if (direction === "in") {
        restoreTextNodes(tracked);
      }
    };
  }, [containerRef, phase, renderedView]);
}
