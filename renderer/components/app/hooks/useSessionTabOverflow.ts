import { useLayoutEffect, useRef, useState } from "react";
import { partitionSessionTabs, SESSION_TAB_ADD_WIDTH } from "@/components/app/logic/sessionTabOverflow";
import type { WorkspaceSessionTab } from "@/components/app/types/workflow.types";

const ACTION_GAP = 8;

export function useSessionTabOverflow(
  tabs: WorkspaceSessionTab[],
  activeTabId: string | null,
  hasLeadingAction: boolean = false,
  hasAddAction: boolean = true,
  hasEndActions: boolean = false
) {
  const containerRef = useRef<HTMLDivElement>(null);
  const leadingActionRef = useRef<HTMLDivElement>(null);
  const addActionRef = useRef<HTMLDivElement>(null);
  const endActionsRef = useRef<HTMLDivElement>(null);
  const [measurements, setMeasurements] = useState({
    width: 0,
    reservedWidth: hasAddAction ? SESSION_TAB_ADD_WIDTH : 0
  });

  useLayoutEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const measure = () => {
      const leadingWidth = leadingActionRef.current?.offsetWidth ?? 0;
      const addWidth = addActionRef.current?.offsetWidth ?? (hasAddAction ? SESSION_TAB_ADD_WIDTH : 0);
      const endWidth = endActionsRef.current?.offsetWidth ?? 0;
      const reservedWidth =
        (leadingWidth > 0 ? leadingWidth + ACTION_GAP : 0) +
        addWidth +
        (endWidth > 0 ? endWidth + ACTION_GAP : 0);
      setMeasurements((current) =>
        current.width === container.clientWidth && current.reservedWidth === reservedWidth
          ? current
          : { width: container.clientWidth, reservedWidth }
      );
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(container);
    if (leadingActionRef.current) observer.observe(leadingActionRef.current);
    if (addActionRef.current) observer.observe(addActionRef.current);
    if (endActionsRef.current) observer.observe(endActionsRef.current);
    return () => observer.disconnect();
  }, [hasLeadingAction, hasAddAction, hasEndActions]);

  return {
    containerRef,
    leadingActionRef,
    addActionRef,
    endActionsRef,
    ...partitionSessionTabs(tabs, activeTabId, measurements.width, measurements.reservedWidth)
  };
}
