import { useContext } from "react";
import { SidebarHoverPreviewContext } from "@/components/app/context/sidebarHoverPreviewContext";
import type { SidebarHoverPreviewContextValue } from "@/components/app/types/sidebarNavigation.types";

export function useOptionalSidebarHoverPreview(): SidebarHoverPreviewContextValue | null {
  return useContext(SidebarHoverPreviewContext);
}
