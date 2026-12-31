import { SIDEBAR_MODE_STRIP_WIDTH } from "@/components/app/constants/uiLayout";
import type { TitleBarBrandAlignment } from "@/components/app/types/titleBarBrand.types";

/**
 * Aligns the Nora title bar icon on the same vertical axis as the side rail (`SidebarModeStrip`)
 * on Linux and Windows. macOS keeps its window controls in that top-left space.
 */
export function resolveTitleBarBrandAlignment(useMacTitleBarChrome: boolean): TitleBarBrandAlignment {
  return useMacTitleBarChrome
    ? { alignToSideRail: false, slotWidth: null }
    : { alignToSideRail: true, slotWidth: SIDEBAR_MODE_STRIP_WIDTH };
}
