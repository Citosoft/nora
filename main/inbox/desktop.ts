import { app, Notification } from "electron";
import { inboxOpenChannel } from "@shared/inbox/gateway";
import type { InboxOpen } from "@shared/ipc/types/inboxGateway.types";
import { startComputersNotifier, startInboxNotifier } from "./notifier";
import type { DesktopInbox, DesktopInboxDeps, InboxNotice } from "@main/types/inbox/inbox.types";

/** Desktop notifications and the Dock or taskbar badge for whatever needs the user, here or on their other computers. */
export function startDesktopInbox(deps: DesktopInboxDeps): DesktopInbox {
  const badgeSupported = process.platform === "darwin" || process.platform === "linux";
  const waiting = { here: 0, elsewhere: 0 };
  const count = (place: keyof typeof waiting) => (value: number): void => {
    waiting[place] = value;
    if (badgeSupported) app.setBadgeCount(waiting.here + waiting.elsewhere);
  };
  const now = (): string => new Date().toISOString();
  const shouldNotify = (): boolean => {
    const window = deps.getMainWindow();
    return deps.notificationsEnabled() && Notification.isSupported() && !!window && !window.isDestroyed() && !window.isFocused();
  };
  const notify = (notice: InboxNotice, runtimeId: string | null): void => {
    const notification = new Notification({ title: notice.title, body: notice.body, icon: deps.getAppIcon(), urgency: "critical" });
    notification.on("click", () => {
      deps.focusMainWindow();
      const window = deps.getMainWindow();
      if (window && !window.isDestroyed()) window.webContents.send(inboxOpenChannel, { runtimeId, target: notice.target } satisfies InboxOpen);
    });
    notification.show();
  };
  const stopHere = startInboxNotifier({ inbox: deps.inbox, now, shouldNotify, notify: (notice) => notify(notice, null), setBadge: count("here") });
  let stopElsewhere: (() => void) | null = null;
  return {
    attachComputers(computers) {
      stopElsewhere?.();
      stopElsewhere = startComputersNotifier({ computers, now, notify, setBadge: count("elsewhere"),
        shouldNotify: () => deps.computerNotificationsEnabled() && shouldNotify() });
    },
    stop() { stopHere(); stopElsewhere?.(); }
  };
}
