import { useEffect, useRef, useState } from "react";
import { SIDEBAR_MODE_STRIP_WIDTH } from "@/components/app/constants/uiLayout";
import { useCanonicalAppSnapshot } from "@/components/app/hooks/useAppDomainState";
import { useOptionalSidebarHoverPreview } from "@/components/app/hooks/useSidebarHoverPreview";
import { useSidebarTextScramble } from "@/components/app/hooks/useSidebarTextScramble";
import { useWorkspaceNavigation } from "@/components/app/hooks/useWorkspaceNavigation";
import { SIDEBAR_HOVER_PREVIEW_TRANSITION_MS } from "@/components/app/logic/workspace-navigation/hoverPreview";
import { resolveWorkspaceSidebarView } from "@/components/app/logic/workspace-navigation/routes";
import { WorkspaceSidebar } from "@/components/app/sidebar/WorkspaceSidebar";
import type { SidebarHoverPreviewOverlayProps } from "@/components/app/types/sidebarNavigation.types";
import type { WorkspaceSidebarView } from "@/components/app/types/workspaceNavigation.types";

function hasFocusedTextInput(container: HTMLDivElement | null): boolean {
  if (!container) return false;
  const active = document.activeElement;
  if (!(active instanceof HTMLElement) || !container.contains(active)) return false;
  return active.tagName === "INPUT" || active.tagName === "TEXTAREA" || active.isContentEditable;
}

/** Slides a previewed sidebar mode or workspace tool out from the rail without unmounting the active sidebar. */
export function SidebarHoverPreviewOverlay({ edge, width, isSidebarCollapsed }: SidebarHoverPreviewOverlayProps) {
  const hoverPreview = useOptionalSidebarHoverPreview();
  const navigation = useWorkspaceNavigation();
  const activeProjectId = useCanonicalAppSnapshot()?.project?.id ?? null;
  const activeView = resolveWorkspaceSidebarView(navigation.preferences.sidebarMode, navigation.route, activeProjectId);
  const previewView = hoverPreview?.previewView ?? null;

  const [renderedView, setRenderedView] = useState<WorkspaceSidebarView | null>(null);
  const [phase, setPhase] = useState<"open" | "exiting">("open");
  const containerRef = useRef<HTMLDivElement | null>(null);
  const pointerInsideRef = useRef(false);

  useSidebarTextScramble(containerRef, renderedView, phase);

  useEffect(() => {
    if (!activeProjectId) {
      setRenderedView(null);
      return;
    }
    if (previewView !== null) {
      setRenderedView(previewView);
      setPhase("open");
      return;
    }
    if (renderedView === null) return;
    // When the user committed the previewed view, hand off immediately to the real sidebar without scrambling out.
    if (renderedView === activeView) {
      setRenderedView(null);
      return;
    }
    setPhase("exiting");
    const timer = window.setTimeout(() => setRenderedView(null), SIDEBAR_HOVER_PREVIEW_TRANSITION_MS);
    return () => window.clearTimeout(timer);
  }, [activeProjectId, activeView, previewView, renderedView]);

  if (!activeProjectId || !hoverPreview || !renderedView) return null;

  return (
    <div
      className="pointer-events-none absolute inset-y-0 z-30 overflow-hidden"
      style={edge === "left" ? { left: SIDEBAR_MODE_STRIP_WIDTH, width } : { right: SIDEBAR_MODE_STRIP_WIDTH, width }}
    >
      <div
        ref={containerRef}
        data-chrome-edge={edge}
        data-collapsed-host={isSidebarCollapsed ? "true" : "false"}
        data-phase={phase}
        onPointerEnter={(event) => {
          if (event.pointerType === "touch") return;
          pointerInsideRef.current = true;
          hoverPreview.keepOpen();
        }}
        onPointerLeave={(event) => {
          if (event.pointerType === "touch") return;
          pointerInsideRef.current = false;
          if (hasFocusedTextInput(containerRef.current)) return;
          hoverPreview.scheduleClose();
        }}
        onBlur={(event) => {
          const nextTarget = event.relatedTarget;
          if (nextTarget instanceof Node && containerRef.current?.contains(nextTarget)) return;
          if (pointerInsideRef.current) return;
          hoverPreview.scheduleClose();
        }}
        className={[
          "sidebar-hover-preview-panel workspace-sidebar-frame pointer-events-auto relative h-full w-full",
          isSidebarCollapsed
            ? edge === "left"
              ? "border-r border-border/70 shadow-xl"
              : "border-l border-border/70 shadow-xl"
            : ""
        ].join(" ")}
      >
        <div key={renderedView} data-chrome-edge={edge} className="sidebar-hover-preview-content h-full w-full">
          <WorkspaceSidebar previewView={renderedView} />
        </div>
      </div>
    </div>
  );
}
