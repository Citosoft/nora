import { PaneVisibilityContext } from "@/components/app/context/paneVisibilityContext";
import { useContext } from "react";

export function usePaneVisible(): boolean {
  return useContext(PaneVisibilityContext);
}
