import type { RuntimeSession } from "@shared/types/remote-access/client/runtimeSession.types";
import { presentBotNotifications } from "@/state/botProfile";
import { useBotNotifications } from "@/hooks/useBotNotifications";
import { usePushNotifications } from "@/hooks/usePushNotifications";
import { ListRow } from "@/components/common/ListRow";

/** The switch that decides whether this bot may notify the user's phones. */
export function BotNotificationsRow({ session, botId }: { session: RuntimeSession; botId: string }) {
  const phone = usePushNotifications();
  const { value, loadError, saveError, saving, save, refresh } = useBotNotifications(session, botId);
  if (!value) {
    return loadError ? <ListRow title="Notifications" subtitle={`${loadError} Tap to try again.`} subtitleLines={0} icon="notifications-outline" onPress={refresh} />
      : <ListRow title="Notifications" subtitle="Loading…" icon="notifications-outline" />;
  }
  const { on, detail, locked } = presentBotNotifications(value, phone);
  return <ListRow title="Notifications" subtitle={saveError ?? detail} subtitleLines={0} icon={on ? "notifications-outline" : "notifications-off-outline"}
    switchedOn={on} disabled={locked || saving} onPress={() => save(!on)} />;
}
