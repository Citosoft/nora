import { createContext, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useCanonicalAppSnapshot } from "@/components/app/hooks/useAppDomainState";
import { useWorkspaceNavigation } from "@/components/app/hooks/useWorkspaceNavigation";
import {
  isHoverPreviewMatchingActiveView,
  isSameSidebarHoverPreview,
  resolveSidebarHoverPreviewView,
  SIDEBAR_HOVER_PREVIEW_CLOSE_DELAY_MS,
  SIDEBAR_HOVER_PREVIEW_OPEN_DELAY_MS
} from "@/components/app/logic/workspace-navigation/hoverPreview";
import { resolveWorkspaceSidebarView } from "@/components/app/logic/workspace-navigation/routes";
import type {
  SidebarHoverPreviewContextValue,
  SidebarHoverPreviewProviderProps,
  SidebarHoverPreviewTarget
} from "@/components/app/types/sidebarNavigation.types";

export const SidebarHoverPreviewContext = createContext<SidebarHoverPreviewContextValue | null>(null);

function hasOpenModalOrPopover(): boolean {
  if (typeof document === "undefined") return false;
  return Boolean(document.querySelector('[role="dialog"], [role="alertdialog"], [data-radix-popper-content-wrapper]'));
}

export function SidebarHoverPreviewProvider({ children }: SidebarHoverPreviewProviderProps) {
  const navigation = useWorkspaceNavigation();
  const hoverPreviewEnabled = navigation.preferences.sidebarRailHoverPreview;
  const activeProjectId = useCanonicalAppSnapshot()?.project?.id ?? null;
  const activeView = resolveWorkspaceSidebarView(navigation.preferences.sidebarMode, navigation.route, activeProjectId);

  const [preview, setPreview] = useState<SidebarHoverPreviewTarget | null>(null);
  const previewRef = useRef<SidebarHoverPreviewTarget | null>(null);
  const enabledRef = useRef(hoverPreviewEnabled);
  const activeViewRef = useRef(activeView);
  const activeProjectIdRef = useRef(activeProjectId);
  const openTimerRef = useRef<number | null>(null);
  const closeTimerRef = useRef<number | null>(null);

  previewRef.current = preview;
  enabledRef.current = hoverPreviewEnabled;
  activeViewRef.current = activeView;
  activeProjectIdRef.current = activeProjectId;

  const cancelOpenTimer = useCallback(() => {
    if (openTimerRef.current !== null) {
      window.clearTimeout(openTimerRef.current);
      openTimerRef.current = null;
    }
  }, []);

  const cancelCloseTimer = useCallback(() => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  }, []);

  const clearPreview = useCallback(() => {
    cancelOpenTimer();
    cancelCloseTimer();
    setPreview((current) => (current === null ? current : null));
  }, [cancelCloseTimer, cancelOpenTimer]);

  const keepOpen = useCallback(() => {
    cancelCloseTimer();
  }, [cancelCloseTimer]);

  const scheduleClose = useCallback(() => {
    cancelOpenTimer();
    if (previewRef.current === null) return;
    cancelCloseTimer();
    closeTimerRef.current = window.setTimeout(() => {
      closeTimerRef.current = null;
      if (hasOpenModalOrPopover()) return;
      setPreview(null);
    }, SIDEBAR_HOVER_PREVIEW_CLOSE_DELAY_MS);
  }, [cancelCloseTimer, cancelOpenTimer]);

  const hoverTarget = useCallback((target: SidebarHoverPreviewTarget) => {
    if (!enabledRef.current) return;
    cancelCloseTimer();
    if (isHoverPreviewMatchingActiveView(target, activeViewRef.current, activeProjectIdRef.current)) {
      cancelOpenTimer();
      setPreview((current) => (current === null ? current : null));
      return;
    }
    if (isSameSidebarHoverPreview(previewRef.current, target)) {
      cancelOpenTimer();
      return;
    }
    cancelOpenTimer();
    if (previewRef.current !== null) {
      setPreview(target);
      return;
    }
    openTimerRef.current = window.setTimeout(() => {
      openTimerRef.current = null;
      if (isHoverPreviewMatchingActiveView(target, activeViewRef.current, activeProjectIdRef.current)) return;
      setPreview(target);
    }, SIDEBAR_HOVER_PREVIEW_OPEN_DELAY_MS);
  }, [cancelCloseTimer, cancelOpenTimer]);

  // Navigating to a different mode, tool, or workspace (or disabling the preference) clears any hover preview.
  useEffect(() => {
    clearPreview();
  }, [activeView, activeProjectId, hoverPreviewEnabled, clearPreview]);

  // Allow dismissing an open hover preview with Escape.
  useEffect(() => {
    if (preview === null) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || hasOpenModalOrPopover()) return;
      clearPreview();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [clearPreview, preview]);

  useEffect(() => () => {
    cancelOpenTimer();
    cancelCloseTimer();
  }, [cancelCloseTimer, cancelOpenTimer]);

  const previewView = useMemo(
    () => resolveSidebarHoverPreviewView(preview, activeProjectId),
    [activeProjectId, preview]
  );

  const value = useMemo<SidebarHoverPreviewContextValue>(
    () => ({ preview, previewView, hoverTarget, keepOpen, scheduleClose, clearPreview }),
    [clearPreview, hoverTarget, keepOpen, preview, previewView, scheduleClose]
  );

  return <SidebarHoverPreviewContext.Provider value={value}>{children}</SidebarHoverPreviewContext.Provider>;
}
