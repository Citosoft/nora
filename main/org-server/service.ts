import { NORA_CLOUD_ORG_SERVER_URL } from "@shared/org-server/constants";
import { parseInviteLink } from "@shared/org-server/inviteLinks";
import { parseServerAddress } from "@shared/org-server/serverTokens";
import { WEB_ADMIN_CAPABILITY } from "@shared/org-server/organizations";
import type { OrgAction } from "@shared/types/org-server/actions.types";
import type { OrgRef, OrgServerView, OrganizationView } from "@shared/types/org-server/gateway.types";
import type { InviteLink, OrgSummary } from "@shared/types/org-server/organizations.types";
import type { OrgEventStream } from "@main/types/org-server/orgServer.types";
import type { OrgServerClient } from "@shared/types/org-server/client.types";
import type { OrganizationService, OrganizationServiceOptions, OrgServerState, StoredOrgServer } from "@main/types/org-server/service.types";
import { resolveActiveOrgRef } from "./activeOrg";
import { OrgServerError, orgServerFailure } from "@shared/org-server/clientErrors";

export const NORA_CLOUD_SERVER_NAME = "Nora Cloud";

interface ServerEntry {
  origin: string;
  name: string;
  hasWebAdmin: boolean;
  status: OrgServerView["status"];
  error: string | null;
  orgs: OrgSummary[];
  /** Increments per refresh so a slow, older answer cannot overwrite a newer one. */
  generation: number;
}

const DISCOVERY_REFRESH_TIMEOUT_MS = 10_000;

/** Actions after which the server's org list (names, roles, membership) may have changed. */
const LIST_CHANGING_ACTIONS: ReadonlySet<OrgAction["kind"]> = new Set(["create-org", "rename-org", "delete-org", "update-member", "remove-member", "accept-invite"]);

const streamKey = (origin: string, orgId: string): string => `${origin}\n${orgId}`;

/**
 * The desktop's view of every org server the user uses: Nora Cloud plus any self-hosted servers they added or joined
 * through an invite. Keeps one live event stream per org while signed in and forwards events to the renderer.
 */
export function createOrganizationService(options: OrganizationServiceOptions): OrganizationService {
  const servers = new Map<string, ServerEntry>();
  const clients = new Map<string, OrgServerClient>();
  const streams = new Map<string, OrgEventStream>();
  let pendingInvite: InviteLink | null = null;
  /** The saved choice; may name an org not listed yet (just joined) or no longer listed, so it is resolved on read. */
  let preferredOrg: OrgRef | null = null;
  let stopped = false;

  const cloudOrigin = options.cloudServer?.origin ?? NORA_CLOUD_ORG_SERVER_URL;
  const cloudName = options.cloudServer?.name ?? NORA_CLOUD_SERVER_NAME;
  const report = (error: unknown): void => { try { options.onError?.(error); } catch { /* Reporting must not throw. */ } };
  const entry = (origin: string, name: string): ServerEntry =>
    ({ origin, name, hasWebAdmin: false, status: options.session() ? "loading" : "signed-out", error: null, orgs: [], generation: 0 });
  servers.set(cloudOrigin, entry(cloudOrigin, cloudName));

  const clientFor = (origin: string): OrgServerClient => {
    let client = clients.get(origin);
    if (!client) { client = options.client(origin); clients.set(origin, client); }
    return client;
  };

  const view = (): OrganizationView => {
    const serverViews = [...servers.values()].map((server) => ({ origin: server.origin, name: server.name,
      isNoraCloud: server.origin === cloudOrigin, hasWebAdmin: server.hasWebAdmin, status: server.status, error: server.error, orgs: server.orgs }));
    return {
      signedIn: options.session() !== null,
      servers: serverViews,
      activeOrg: resolveActiveOrgRef(serverViews, preferredOrg),
      pendingInvite
    };
  };
  const changed = (): OrganizationView => {
    const current = view();
    if (!stopped) { try { options.onChanged(current); } catch (error) { report(error); } }
    return current;
  };

  const persist = async (): Promise<void> => {
    const stored: StoredOrgServer[] = [...servers.values()]
      .filter((server) => server.origin !== cloudOrigin)
      .map(({ origin, name }) => ({ origin, name }));
    await options.store.save({ version: 1, servers: stored, activeOrg: preferredOrg });
  };

  /** Opens streams for orgs the user belongs to and closes the rest, so sockets always match the org lists. */
  const syncStreams = (): void => {
    const wanted = new Set<string>();
    if (!stopped && options.session()) {
      for (const server of servers.values()) for (const org of server.orgs) wanted.add(streamKey(server.origin, org.id));
    }
    for (const [key, stream] of streams) if (!wanted.has(key)) { stream.close(); streams.delete(key); }
    for (const server of servers.values()) {
      for (const org of server.orgs) {
        const key = streamKey(server.origin, org.id);
        if (!wanted.has(key) || streams.has(key)) continue;
        streams.set(key, options.stream(server.origin, org.id, {
          onEvent: (event) => {
            try { options.onEvent({ server: server.origin, orgId: org.id, event }); } catch (error) { report(error); }
            if (event.type === "org-changed") void refreshServer(server.origin);
          },
          onEnded: () => { streams.get(key)?.close(); streams.delete(key); void refreshServer(server.origin); }
        }));
      }
    }
  };

  const refreshServer = async (origin: string): Promise<void> => {
    const server = servers.get(origin);
    if (!server || stopped) return;
    const generation = ++server.generation;
    if (!options.session()) {
      Object.assign(server, { status: "signed-out", error: null, orgs: [] });
      syncStreams(); changed(); return;
    }
    if (server.status !== "ready") { server.status = "loading"; changed(); }
    try {
      const { orgs } = await clientFor(origin).run({ kind: "list-orgs" }, AbortSignal.timeout(30_000));
      if (server.generation !== generation || servers.get(origin) !== server) return;
      Object.assign(server, { status: "ready", error: null, orgs });
    } catch (error) {
      if (server.generation !== generation || servers.get(origin) !== server) return;
      // Keep the last known orgs on a transient failure so the UI does not flicker empty.
      Object.assign(server, { status: "error", error: orgServerFailure(error, "Could not load organisations.").message });
    }
    syncStreams(); changed();
  };

  /** Learns what a server supports. An unreachable server keeps what was last known; its org list reports the failure. */
  const refreshCapabilities = async (origin: string): Promise<void> => {
    if (!options.session()) return;
    const discovery = await clientFor(origin).discover(AbortSignal.timeout(DISCOVERY_REFRESH_TIMEOUT_MS)).catch(() => null);
    const server = servers.get(origin);
    if (discovery === null || !server || stopped) return;
    const hasWebAdmin = discovery.capabilities.includes(WEB_ADMIN_CAPABILITY);
    if (server.hasWebAdmin === hasWebAdmin) return;
    server.hasWebAdmin = hasWebAdmin;
    changed();
  };

  const refreshAll = async (): Promise<OrganizationView> => {
    await Promise.all([...servers.keys()].flatMap((origin) => [refreshServer(origin), refreshCapabilities(origin)]));
    return view();
  };

  const addServer = async (address: string): Promise<string> => {
    const origin = parseServerAddress(address);
    if (!origin) throw new OrgServerError("invalid", "Enter a server address such as nora.example.com.");
    if (servers.has(origin)) return origin;
    const discovery = await clientFor(origin).discover(AbortSignal.timeout(30_000));
    if (servers.has(origin)) return origin;
    servers.set(origin, { ...entry(origin, discovery.name), hasWebAdmin: discovery.capabilities.includes(WEB_ADMIN_CAPABILITY) });
    await persist();
    void refreshServer(origin);
    return origin;
  };

  return {
    async start() {
      const state: OrgServerState = await options.store.load();
      preferredOrg = state.activeOrg;
      for (const stored of state.servers) if (!servers.has(stored.origin)) servers.set(stored.origin, entry(stored.origin, stored.name));
      changed();
      await refreshAll();
    },
    view,
    refresh: refreshAll,
    async addServer(address) { await addServer(address); return view(); },
    async removeServer(origin) {
      if (origin === cloudOrigin) throw new OrgServerError("invalid", `${cloudName} cannot be removed.`);
      if (!servers.delete(origin)) return view();
      clients.delete(origin);
      syncStreams();
      await persist();
      return changed();
    },
    openInvite(link) {
      const invite = parseInviteLink(link);
      if (!invite) return false;
      pendingInvite = invite;
      changed();
      return true;
    },
    dismissInvite() { pendingInvite = null; return changed(); },
    async selectOrg(org) {
      preferredOrg = org;
      await persist();
      return changed();
    },
    async acceptInvite() {
      const invite = pendingInvite;
      if (!invite) throw new OrgServerError("not-found", "There is no invite to accept.");
      const origin = await addServer(invite.server);
      await clientFor(origin).run({ kind: "accept-invite", orgId: invite.orgId, code: invite.code }, AbortSignal.timeout(30_000));
      if (pendingInvite === invite) pendingInvite = null;
      await refreshServer(origin);
      return changed();
    },
    async run(origin, action) {
      if (!servers.has(origin)) return { ok: false, code: "not-found", message: "Add this server before using its organisations." };
      try {
        const value = await clientFor(origin).run(action, AbortSignal.timeout(60_000));
        if (LIST_CHANGING_ACTIONS.has(action.kind)) void refreshServer(origin);
        return { ok: true, value };
      } catch (error) {
        return { ok: false, ...orgServerFailure(error, "The organisation server could not complete this request.") };
      }
    },
    sessionChanged() {
      options.tokens.clear();
      for (const stream of streams.values()) stream.close();
      streams.clear();
      for (const server of servers.values()) server.orgs = [];
      void refreshAll().catch(report);
    },
    shutdown() {
      stopped = true;
      for (const stream of streams.values()) stream.close();
      streams.clear();
    }
  };
}
