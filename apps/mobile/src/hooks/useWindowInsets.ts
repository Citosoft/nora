import { useContext } from "react";
import { useSafeAreaInsets, type EdgeInsets } from "react-native-safe-area-context";
import { WindowInsetsContext } from "@/context/windowInsetsContext";

/** Insets for something covering the whole window, such as a sheet, whichever screen opened it. */
export function useWindowInsets(): EdgeInsets {
  const nearest = useSafeAreaInsets();
  return useContext(WindowInsetsContext) ?? nearest;
}
