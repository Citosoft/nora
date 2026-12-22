import { app } from "electron";
import { saveComposerAttachment } from "@main/helpers/composerAttachments";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { REMOTE_WEB_APP_ORIGIN } from "@shared/remote-access/constants";
import { isDevServiceOverrideAllowed, resolveControlPlaneOrigin } from "@main/helpers/serviceEndpoints";
import { clerkFrontendHost } from "@main/account/config";
import type { DesktopRemoteAccessOptions } from "@main/types/remote-access/desktop.types";
import type { RemoteAccessService } from "@main/types/remote-access/service.types";
import { createRemoteAccessService } from "./service";
import { createRemoteStateStore } from "./store";
import { remoteCredentialCodec } from "./credentialCodec";
import { createRemoteControlPlane } from "./controlPlane";
import { createRemoteTokenVerifier } from "./auth";
import { createRemoteConnector } from "./connector/process";
import { openRemoteAuditLog } from "./auditLog";
import { createProviderUsageReader } from "./providerUsage";
import { startRuntimeServer } from "./http/server";
import { createPhoneMutedBots, inboxItemBotId } from "@main/inbox/phoneMutedBots";
import { startPhonePushNotifier } from "@main/inbox/phonePush";

const PROVIDER_USAGE_MAX_AGE_MS = 60_000;
const PROVIDER_USAGE_WAIT_MS = 10_000;

/** Desktop composition only: the coordinator and runtime transport accept no Electron dependencies. */
export function createDesktopRemoteAccess(options: DesktopRemoteAccessOptions): RemoteAccessService {
  const issuerHost = clerkFrontendHost(options.account.config().publishableKey);
  const origins = [REMOTE_WEB_APP_ORIGIN];
  const verifier = issuerHost ? createRemoteTokenVerifier({ issuer: `https://${issuerHost}`, origins })
    : { async verify(): Promise<never> { throw new Error("Account sign-in is unavailable."); } };
  const providerUsage = createProviderUsageReader({ read: options.providerUsage, now: Date.now, maxAgeMs: PROVIDER_USAGE_MAX_AGE_MS, waitMs: PROVIDER_USAGE_WAIT_MS });
  let audit: ReturnType<typeof openRemoteAuditLog> | null = null;
  const activityLog = () => { audit ??= openRemoteAuditLog(path.join(options.directory, "remote-access-audit.sqlite")); return audit; };
  const mutedBots = createPhoneMutedBots(options.directory);
  let service: RemoteAccessService | null = null;
  service = createRemoteAccessService({
    environment: "desktop",
    store: createRemoteStateStore({ path: path.join(options.directory, "remote-access.json"), name: options.name, nextId: randomUUID, codec: remoteCredentialCodec }),
    control: createRemoteControlPlane({ origin: resolveControlPlaneOrigin(process.env, isDevServiceOverrideAllowed(app.isPackaged)), fetch, sessionToken: options.account.sessionToken }),
    session: options.account.session,
    connector: createRemoteConnector({ directory: path.join(options.directory, "remote-connector"), platform: process.platform, arch: process.arch, fetch, env: process.env }),
    startServer: (port, permits, presence) => startRuntimeServer({ port, permits, presence, verifier, origins, host: options.host, inbox: options.inbox, boot: options.boot, management: options.management,
      ...(options.respondOrgApproval ? { respondOrgApproval: options.respondOrgApproval } : {}),
      ...(options.readOrgThread ? { readOrgThread: options.readOrgThread } : {}),
      ...(options.replyOrgThread ? { replyOrgThread: options.replyOrgThread } : {}),
      providerUsage,
      routines: options.routines,
      botNotifications: { computerEnabled: options.phonePushEnabled, muted: mutedBots },
      attachments: { save: (payload) => saveComposerAttachment(payload, options.attachmentDirectory) },
      runtimeVersion: options.runtimeVersion, environment: "desktop", name: () => service?.view().runtime?.name ?? (options.name.trim().slice(0, 64) || "Nora"),
      hostname: () => service?.view().runtime?.hostname ?? null, record: (entry) => activityLog().record(entry), now: Date.now }),
    activity: (limit) => activityLog().activity(limit), onChanged: options.onChanged, close: () => audit?.close()
  });
  const coordinator = service;
  const stopPhonePush = startPhonePushNotifier({ inbox: options.inbox, now: () => new Date().toISOString(), enabled: options.phonePushEnabled,
    muted: (item) => {
      const botId = inboxItemBotId(item, (id) => options.host.header(id)?.conversation ?? null);
      return botId !== null && mutedBots.has(botId);
    },
    send: (notifications) => coordinator.notifyPhones(notifications),
    setTimeout(callback, delayMs) { const timer = setTimeout(callback, delayMs); return { cancel: () => clearTimeout(timer) }; },
    onError: (error) => console.warn("Phone notification failed:", error instanceof Error ? error.message : "unknown error") });
  return { ...coordinator, shutdown() { stopPhonePush(); return coordinator.shutdown(); } };
}
