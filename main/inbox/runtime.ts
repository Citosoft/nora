import { inboxChangedChannel } from "@shared/inbox/gateway";
import { createStoredInbox } from "./storedService";
import { startDesktopInbox } from "./desktop";
import type { InboxRuntime, InboxRuntimeDeps } from "@main/types/inbox/inboxRuntime.types";

/** Connects the inbox service to the desktop: window updates, notifications and the badge. */
export function startInboxRuntime(deps: InboxRuntimeDeps): InboxRuntime {
  const { getMainWindow, getAppIcon, focusMainWindow, notificationsEnabled, computerNotificationsEnabled, ...stored } = deps;
  const service = createStoredInbox(stored);
  const stopService = service.start();
  const stopBroadcast = service.subscribe((snapshot) => {
    const window = getMainWindow();
    if (window && !window.isDestroyed()) window.webContents.send(inboxChangedChannel, snapshot);
  });
  const desktop = startDesktopInbox({ inbox: service, getMainWindow, getAppIcon, notificationsEnabled, computerNotificationsEnabled, focusMainWindow });
  return { service, attachComputers: desktop.attachComputers, stop() { desktop.stop(); stopBroadcast(); stopService(); } };
}
