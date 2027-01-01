import { createContext, type ReactNode } from "react";
import { useSafeAreaInsets, type EdgeInsets } from "react-native-safe-area-context";

export const WindowInsetsContext = createContext<EdgeInsets | null>(null);

/** Keeps the whole window's insets in reach of sheets opened inside a tab, where the nearest insets also count the tab bar. */
export function WindowInsetsProvider({ children }: { children: ReactNode }) {
  return <WindowInsetsContext.Provider value={useSafeAreaInsets()}>{children}</WindowInsetsContext.Provider>;
}
