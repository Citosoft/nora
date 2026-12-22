import { Linking } from "react-native";
import type { SegmentOption } from "@/types/listUi.types";
import type { ThemePreference } from "@/types/preferences.types";
import { layout } from "@/theme/tokens";
import { usePreferences } from "@/hooks/usePreferences";
import { usePushNotifications } from "@/hooks/usePushNotifications";
import { presentPushStatus } from "@/state/pushNotificationStatus";
import { ControlRow } from "@/components/common/ControlRow";
import { ListRow } from "@/components/common/ListRow";
import { ListSection } from "@/components/common/ListSection";
import { SegmentedControl } from "@/components/common/SegmentedControl";

const themes: readonly SegmentOption<ThemePreference>[] = [
  { id: "system", text: "Auto" },
  { id: "light", text: "Light" },
  { id: "dark", text: "Dark" }
];

/** Settings of this phone or browser. Notifications are hidden where they cannot arrive (the web app and demo mode). */
export function AppSection() {
  const { preferences, update } = usePreferences();
  const push = usePushNotifications();
  const notifications = push.supported ? presentPushStatus(push.enabled, push.status) : null;
  return (
    <ListSection header="App" separatorInset={layout.rowIconInset}>
      <ControlRow title="Appearance" icon="contrast-outline">
        <SegmentedControl label="Appearance" options={themes} selectedId={preferences.theme} onSelect={(theme) => void update((current) => ({ ...current, theme }))} />
      </ControlRow>
      {notifications ? <ListRow title="Notifications" subtitle={notifications.detail} subtitleLines={0} icon="notifications-outline" switchedOn={notifications.on} disabled={push.busy}
        onPress={() => void push.setEnabled(!notifications.on)} /> : null}
      {notifications?.openSettings ? <ListRow title="Open phone settings" icon="open-outline" accessory="chevron" onPress={() => void Linking.openSettings()} /> : null}
    </ListSection>
  );
}
