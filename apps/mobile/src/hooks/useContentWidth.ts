import { layout } from "@/theme/tokens";
import { useIsWideLayout } from "./useIsWideLayout";

/** The widest a list or settings page grows: a phone-style column on small windows, roomier on desktop-sized ones unless it is `narrow`. */
export function useContentWidth(narrow = false): number {
  const wide = useIsWideLayout();
  return wide && !narrow ? layout.wideContentWidth : layout.maxContentWidth;
}
