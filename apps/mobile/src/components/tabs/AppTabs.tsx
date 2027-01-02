import { NativeTabs } from "expo-router/native-tabs";
import { appTabs } from "@/config/appTabs";
import { tabImages } from "@/config/tabImages";
import { useIsWideLayout } from "@/hooks/useIsWideLayout";
import { useTheme } from "@/hooks/useTheme";
import { useWaitingCount } from "@/hooks/useWaitingCount";

/**
 * The system's own tab bar: Liquid Glass on iOS 26, Material on Android. Wide windows have the sidebar instead.
 * It draws Apple's symbols larger than we want and offers no size for them, so iPhones get our own icons too.
 * Screens already pad for the safe area, which includes the bar here, so iOS must not inset their lists again.
 */
export function AppTabs() {
  const { colors } = useTheme();
  const wide = useIsWideLayout();
  const waiting = useWaitingCount();
  return (
    <NativeTabs hidden={wide} labelVisibilityMode="unlabeled" tintColor={colors.text} badgeBackgroundColor={colors.tones.attention.solid}>
      {appTabs.map(({ route, label }) => (
        <NativeTabs.Trigger key={route} name={route} accessibilityLabel={route === "(inbox)" && waiting ? `${label}, ${waiting} waiting for you` : label} disableAutomaticContentInsets contentStyle={{ backgroundColor: colors.background }}>
          <NativeTabs.Trigger.Icon renderingMode="template" src={tabImages[route]} />
          <NativeTabs.Trigger.Label hidden />
          {route === "(inbox)" && waiting ? <NativeTabs.Trigger.Badge>{String(waiting)}</NativeTabs.Trigger.Badge> : null}
        </NativeTabs.Trigger>
      ))}
    </NativeTabs>
  );
}
