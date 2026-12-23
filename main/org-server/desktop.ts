import { app } from "electron";
import { isDevServiceOverrideAllowed, resolveCloudOrgServer, resolveControlPlaneOrigin } from "@main/helpers/serviceEndpoints";
import { createRemoteControlPlane } from "@main/remote-access/controlPlane";
import type { DesktopOrganizationsOptions } from "@main/types/org-server/desktop.types";
import type { OrganizationService } from "@main/types/org-server/service.types";
import { createOrgServerClient } from "@shared/org-server/client";
import { SERVER_TOKEN_LIMITS } from "@shared/org-server/constants";
import { createServerTokenCache } from "@shared/org-server/serverTokenCache";
import { startOrgEventStream } from "./events";
import { createOrganizationService } from "./service";
import { createOrgServerStore } from "./store";
import { openWsOrgEventSocket } from "./wsSocket";

const warn = (what: string) => (error: unknown): void => console.warn(`${what}:`, error instanceof Error ? error.message : "unknown error");

/** Desktop composition only: the service and its parts take no Electron dependencies. */
export function createDesktopOrganizations(options: DesktopOrganizationsOptions): OrganizationService {
  const allowDevOverrides = isDevServiceOverrideAllowed(app.isPackaged);
  const controlOrigin = resolveControlPlaneOrigin(process.env, allowDevOverrides);
  const cloudServer = resolveCloudOrgServer(process.env, allowDevOverrides);
  const control = createRemoteControlPlane({ origin: controlOrigin, fetch, sessionToken: options.account.sessionToken });
  const tokens = createServerTokenCache({ session: options.account.session, issue: control.issueServerToken, now: Date.now,
    refreshMarginMs: SERVER_TOKEN_LIMITS.refreshBeforeExpirySeconds * 1000 });
  const scheduler = { setTimeout(callback: () => void, delayMs: number) { const timer = setTimeout(callback, delayMs); return { cancel: () => clearTimeout(timer) }; } };
  return createOrganizationService({
    store: createOrgServerStore(options.directory, warn("Saved organisation servers could not be read"), cloudServer.origin),
    cloudServer,
    session: options.account.session,
    tokens,
    client: (origin) => createOrgServerClient({ origin, fetch, tokens }),
    stream: (origin, orgId, callbacks) => startOrgEventStream({ origin, orgId, tokens, open: openWsOrgEventSocket, scheduler,
      random: Math.random, ...callbacks, onError: warn("Organisation events disconnected") }),
    onChanged: options.onChanged,
    onEvent: options.onEvent,
    onError: warn("Organisations")
  });
}
