import { router } from "expo-router";
import { routes } from "@/navigation/routes";
import { useIsWideLayout } from "@/hooks/useIsWideLayout";
import { NavButton } from "@/components/common/NavButton";
import { Screen } from "@/components/common/Screen";
import { AppSection } from "@/components/settings/AppSection";
import { ComputersSection } from "@/components/settings/ComputersSection";
import { InformationSection } from "@/components/settings/InformationSection";
import { ProfileHeader } from "@/components/settings/ProfileHeader";
import { SignOutSection } from "@/components/settings/SignOutSection";

const close = (): void => {
  if (router.canGoBack()) router.back();
  else router.replace(routes.home);
};

/** Controls only; anything that needs explaining has its own page (`HelpScreen`). */
export function SettingsScreen() {
  const wide = useIsWideLayout();
  return (
    <Screen title="Settings" narrow back={wide ? undefined : { label: "the last page", fallbackHref: routes.dashboard }} trailing={wide ? <NavButton label="Done" prominent onPress={close} /> : undefined}>
      <ProfileHeader />
      <ComputersSection />
      <AppSection />
      <InformationSection />
      <SignOutSection />
    </Screen>
  );
}
