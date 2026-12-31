import { app } from "electron";
import { isDevServiceOverrideAllowed, resolveControlPlaneOrigin } from "@main/helpers/serviceEndpoints";
import { clerkIssuer } from "@main/account/config";
import type { DesktopRemoteAccessOptions } from "@main/types/remote-access/desktop.types";
import type { RemoteAccessService } from "@main/types/remote-access/service.types";
import { createRemoteAccessHost } from "./host";
import { remoteCredentialCodec } from "./credentialCodec";
import { createRemoteControlPlane } from "./controlPlane";
import { createPhoneMutedBots, inboxItemBotId } from "@main/inbox/phoneMutedBots";
import { startPhonePushNotifier } from "@main/inbox/phonePush";

/** Desktop composition only: the signed-in account, the OS keychain and phone notifications around the shared host. */
export function createDesktopRemoteAccess(options: DesktopRemoteAccessOptions): RemoteAccessService {
  const { account, phonePushEnabled, ...shared } = options;
  const mutedBots = createPhoneMutedBots(options.directory);
  const coordinator = createRemoteAccessHost({ ...shared, environment: "desktop", issuer: clerkIssuer(account.config().publishableKey),
    credentialCodec: remoteCredentialCodec, session: account.session,
    control: createRemoteControlPlane({ origin: resolveControlPlaneOrigin(process.env, isDevServiceOverrideAllowed(app.isPackaged)), fetch, sessionToken: account.sessionToken }),
    botNotifications: { computerEnabled: phonePushEnabled, muted: mutedBots } });
  const stopPhonePush = startPhonePushNotifier({ inbox: options.inbox, now: () => new Date().toISOString(), enabled: phonePushEnabled,
    muted: (item) => {
      const botId = inboxItemBotId(item, (id) => options.host.header(id)?.conversation ?? null);
      return botId !== null && mutedBots.has(botId);
    },
    send: (notifications) => coordinator.notifyPhones(notifications),
    setTimeout(callback, delayMs) { const timer = setTimeout(callback, delayMs); return { cancel: () => clearTimeout(timer) }; },
    onError: (error) => console.warn("Phone notification failed:", error instanceof Error ? error.message : "unknown error") });
  return { ...coordinator, shutdown() { stopPhonePush(); return coordinator.shutdown(); } };
}
