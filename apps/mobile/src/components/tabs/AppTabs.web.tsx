import { router } from "expo-router";
import { Tabs } from "expo-router/js-tabs";
import { SafeAreaInsetsContext, useSafeAreaInsets } from "react-native-safe-area-context";
import type { ReactNode } from "react";
import { appTabs } from "@/config/appTabs";
import { layout } from "@/theme/tokens";
import { useIsWideLayout } from "@/hooks/useIsWideLayout";
import { useTheme } from "@/hooks/useTheme";
import { TabBar } from "./TabBar";

/** Browsers have no system tab bar, so the web app floats a frosted one in the same place. Wide windows have the sidebar instead. */
export function AppTabs() {
  const { colors } = useTheme();
  const wide = useIsWideLayout();
  return (
    <Tabs screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: colors.background } }} screenLayout={({ children }) => <AboveTabBar bar={!wide}>{children}</AboveTabBar>}
      tabBar={({ state, navigateToTab }) => wide ? null : (
        <TabBar routes={state.routes} selectedKey={state.routes[state.index]?.key} onSelect={(key) => {
          // Tapping the tab you are on returns to its first page, as the system's bar does.
          if (key !== state.routes[state.index]?.key) navigateToTab(key);
          else if (router.canDismiss()) router.dismissAll();
        }} />
      )}>
      {appTabs.map(({ route, label }) => <Tabs.Screen key={route} name={route} options={{ title: label }} />)}
    </Tabs>
  );
}

/** Counts the bar as part of the safe area, as iOS does, so lists end above it while still scrolling behind it. */
function AboveTabBar({ bar, children }: { bar: boolean; children: ReactNode }) {
  const insets = useSafeAreaInsets();
  return <SafeAreaInsetsContext.Provider value={bar ? { ...insets, bottom: Math.max(insets.bottom, layout.tabBarMargin) + layout.tabBarHeight } : insets}>{children}</SafeAreaInsetsContext.Provider>;
}
