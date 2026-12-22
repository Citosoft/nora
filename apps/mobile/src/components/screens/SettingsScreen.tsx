import { router } from "expo-router";
import { routes } from "@/navigation/routes";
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
  return (
    <Screen title="Settings" narrow trailing={<NavButton label="Done" prominent onPress={close} />}>
      <ProfileHeader />
      <ComputersSection />
      <AppSection />
      <InformationSection />
      <SignOutSection />
    </Screen>
  );
}
