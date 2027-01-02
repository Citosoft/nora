import os from "node:os";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { REMOTE_WEB_APP_ORIGIN } from "@shared/remote-access/constants";
import { cloneRepository } from "@main/helpers/cloneRepository";
import { saveComposerAttachment } from "@main/helpers/composerAttachments";
import type { RemoteAccessHostOptions } from "@main/types/remote-access/host.types";
import type { RemoteAccessService } from "@main/types/remote-access/service.types";
import { createRemoteAccessService } from "./service";
import { createRemoteStateStore } from "./store";
import { createRemoteTokenVerifier } from "./auth";
import { createRemoteConnector } from "./connector/process";
import { openRemoteAuditLog } from "./auditLog";
import { createProviderUsageReader } from "./providerUsage";
import { createAgentAccounts } from "./agent-accounts/service";
import { createRemoteConnectors } from "./connectors/service";
import { createRemoteWorkspaces } from "./workspace-setup/service";
import { createWorkbenchFiles } from "./workbench/files";
import { workbenchOperations } from "./workbench/operations";
import { startShell } from "./workbench/shell";
import { createWorkbenchTerminals } from "./workbench/terminals";
import { startRuntimeServer } from "./http/server";

const PROVIDER_USAGE_MAX_AGE_MS = 60_000;
const PROVIDER_USAGE_WAIT_MS = 10_000;
/** As long as the codes agents hand out last. */
const SIGN_IN_TIMEOUT_MS = 15 * 60_000;
const DEFAULT_NAME = "Nora";

export const remoteStatePath = (directory: string): string => path.join(directory, "remote-access.json");

/** Remote access for any host. Must load without Electron, so a server can use it. */
export function createRemoteAccessHost(options: RemoteAccessHostOptions): RemoteAccessService {
  const { environment, directory, attachmentDirectory, name, issuer, credentialCodec, control, session, onChanged, addFolder, ...api } = options;
  const origins = [REMOTE_WEB_APP_ORIGIN];
  const verifier = issuer ? createRemoteTokenVerifier({ issuer, origins })
    : { async verify(): Promise<never> { throw new Error("Account sign-in is unavailable."); } };
  const providerUsage = createProviderUsageReader({ read: options.providerUsage, now: Date.now, maxAgeMs: PROVIDER_USAGE_MAX_AGE_MS, waitMs: PROVIDER_USAGE_WAIT_MS });
  const workspaces = createRemoteWorkspaces({ addFolder, clone: cloneRepository, homeDirectory: os.homedir(), nextId: randomUUID });
  const agentAccounts = createAgentAccounts({ host: options.host, nextId: randomUUID, timeoutMs: SIGN_IN_TIMEOUT_MS });
  const connectors = createRemoteConnectors(options.connectors);
  const files = createWorkbenchFiles({ operations: workbenchOperations,
    workspaces: () => options.boot().workspaces.map(({ id, kind, workspace }) => ({ id, path: workspace.path, personal: kind === "personal" })) });
  // A desktop is someone's own screen, so only servers, which have none, hand out shells.
  const terminals = environment === "server" ? createWorkbenchTerminals({ startShell, nextId: randomUUID, checkout: files.checkout }) : null;
  let audit: ReturnType<typeof openRemoteAuditLog> | null = null;
  const activityLog = () => { audit ??= openRemoteAuditLog(path.join(directory, "remote-access-audit.sqlite")); return audit; };
  const service: RemoteAccessService = createRemoteAccessService({
    environment, control, session, onChanged,
    store: createRemoteStateStore({ path: remoteStatePath(directory), name, nextId: randomUUID, codec: credentialCodec }),
    connector: createRemoteConnector({ directory: path.join(directory, "remote-connector"), platform: process.platform, arch: process.arch, fetch, env: process.env }),
    startServer: (port, permits, presence) => startRuntimeServer({ ...api, port, permits, presence, verifier, origins, environment, providerUsage, workspaces, agentAccounts, connectors, files, ...(terminals ? { terminals } : {}),
      attachments: { save: (payload) => saveComposerAttachment(payload, attachmentDirectory) },
      name: () => service.view().runtime?.name ?? (name.trim().slice(0, 64) || DEFAULT_NAME),
      hostname: () => service.view().runtime?.hostname ?? null, record: (entry) => activityLog().record(entry), now: Date.now }),
    activity: (limit) => activityLog().activity(limit), close: () => { workspaces.close(); terminals?.close(); agentAccounts.close(); connectors.close(); audit?.close(); }
  });
  return service;
}
