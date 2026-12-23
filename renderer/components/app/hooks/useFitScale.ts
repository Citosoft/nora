import { useCallback, useEffect, useRef, useState } from "react";

/** Scales a fixed-size design down to fit its container's width, and its height when given; it never scales up. */
export function useFitScale(designWidth: number, designHeight?: number) {
  const [element, setElement] = useState<HTMLElement | null>(null);
  const [scale, setScale] = useState(1);
  const frame = useRef(0);
  const ref = useCallback((node: HTMLElement | null) => setElement(node), []);
  useEffect(() => {
    if (!element) return;
    const measure = () => setScale(Math.min(
      1,
      element.clientWidth / designWidth,
      designHeight === undefined ? 1 : element.clientHeight / designHeight
    ));
    measure();
    const observer = new ResizeObserver(() => { cancelAnimationFrame(frame.current); frame.current = requestAnimationFrame(measure); });
    observer.observe(element);
    return () => { observer.disconnect(); cancelAnimationFrame(frame.current); };
  }, [element, designWidth, designHeight]);
  return { ref, scale };
}
