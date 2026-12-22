import { useState } from "react";
import { router } from "expo-router";
import { layout } from "@/theme/tokens";
import { routes } from "@/navigation/routes";
import { detectInstallContext } from "@/platform/installContext";
import { installInstructions } from "@/state/installInstructions";
import { useAppUpdateStatus } from "@/hooks/useAppUpdateStatus";
import { ListRow } from "@/components/common/ListRow";
import { ListSection } from "@/components/common/ListSection";

/** Links to the pages that explain things, so the explanations stay out of the settings themselves. */
export function InformationSection() {
  const { info } = useAppUpdateStatus();
  const [canInstall] = useState(() => installInstructions(detectInstallContext()) !== null);
  return (
    <ListSection header="Information" separatorInset={layout.rowIconInset}>
      <ListRow title="Privacy and security" icon="shield-checkmark-outline" accessory="chevron" onPress={() => router.push(routes.help("privacy"))} />
      {canInstall ? <ListRow title="Add to Home Screen" icon="phone-portrait-outline" accessory="chevron" onPress={() => router.push(routes.help("home-screen"))} /> : null}
      <ListRow title="About Nora" value={info.version} icon="information-circle-outline" accessory="chevron" onPress={() => router.push(routes.about)} />
    </ListSection>
  );
}
