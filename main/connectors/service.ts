import { storedAuth, visibleAuth } from "./authSettings";
import { checkMail, isLocalMail } from "./mail/server";
import { microsoftMail } from "./mail/microsoft";
import { galleryEntryForUrl } from "@shared/connectors/gallery";
import { CONNECTOR_OAUTH_CALLBACK_PORT, connectorInputSchema, isAllowedConnectorUrl } from "@shared/connectors/contracts";
import { availableConnectors, CONNECTOR_ACCESS_ALL, connectorSelectedFor } from "@shared/connectors/access";
import type { Connector, ConnectorInput, ConnectorSubject } from "@shared/types/connectors/connectors.types";
import type { ConnectorAuthorizationHints, ConnectorRuntimeState, ConnectorService, ConnectorServiceOptions, StoredConnector } from "@main/types/connectors/connectors.types";
import { createConnectorCredentials } from "./credentials";
import { createConnectorGateway } from "./gateway";
import { ConnectorOAuthClient } from "./oauthClient";
import { createOAuthCallbackHost } from "./oauthCallback";
import { ConnectorSignInStopped } from "./signInStopped";
import { probeConnector } from "./probe";
import { createConnectorToolClient } from "./toolClient";
import { ConnectorToolError } from "./toolError";
import { authorizeConnector } from "./authorize";
import { connectorConnectionError } from "./connectionError";
import { createConnectorNetwork } from "./network";
import { uniqueServerName } from "./serverName";

/**
 * Browser sign-in waits on the user, who may have to pick an account, pass a device check on their phone and read the consent
 * screen first. Give up after this so an abandoned sign-in releases its callback.
 */
export const SIGN_IN_TIMEOUT_MS = 15 * 60_000;
const CHECKING: ConnectorRuntimeState = { status: "checking", tools: [] };
const DISABLED: ConnectorRuntimeState = { status: "disabled", tools: [] };
const NEEDS_AUTH: ConnectorRuntimeState = { status: "needs-auth", tools: [], message: "Sign in to let threads use this connector." };
const errorText = (error: unknown): string => error instanceof Error && error.message ? error.message : "Unknown error";

/**
 * Connectors added directly in Nora: remote MCP servers Nora signs in to itself and hands to every provider thread through its
 * gateway. Status comes from Nora connecting to each server, re-checked on change, refresh and when the gateway sees a rejection.
 */
export function createConnectorService(options: ConnectorServiceOptions): ConnectorService {
  const { store } = options;
  const network = options.fetch ? null : createConnectorNetwork();
  const fetchFn = options.fetch ?? network?.fetch;
  const credentials = createConnectorCredentials({ store, ...(fetchFn ? { fetch: fetchFn } : {}) });
  const states = new Map<string, ConnectorRuntimeState>();
  /** Last tools seen while connected; kept through sign-outs so a signed-out thread can still offer them. */
  const knownTools = new Map<string, Connector["tools"]>();
  const checks = new Map<string, number>();
  const signIns = new Map<string, AbortController>();

  const view = (connector: StoredConnector): Connector => {
    const state = connector.enabled ? states.get(connector.id) ?? CHECKING : DISABLED;
    const logo = state.logo ?? galleryEntryForUrl(connector.url)?.logo;
    return { id: connector.id, name: connector.name, serverName: connector.serverName, url: connector.url, enabled: connector.enabled,
      auth: visibleAuth(connector, store),
      access: connector.access, status: state.status, tools: state.tools, ...(logo ? { logo } : {}), ...(state.message ? { message: state.message } : {}) };
  };
  const list = (): Connector[] => store.list().map(view);
  const publish = (): void => options.onChanged(list());
  const setState = (id: string, state: ConnectorRuntimeState): void => {
    states.set(id, state);
    if (state.status === "connected") { knownTools.set(id, state.tools); options.authPrompts?.signedIn(id); }
    publish();
  };
  const existing = (id: string): StoredConnector => {
    const connector = store.get(id);
    if (!connector) throw new Error("This connector no longer exists.");
    return connector;
  };

  /** Only the latest check of a connector records its result, so a slow earlier one never overwrites a newer status. */
  async function check(id: string, verify = false): Promise<void> {
    const connector = store.get(id);
    if (!connector?.enabled) return;
    const sequence = (checks.get(id) ?? 0) + 1;
    checks.set(id, sequence);
    setState(id, CHECKING);
    const problem = store.secretsProblem(id);
    const probe = problem ? { ...NEEDS_AUTH, message: problem } : await (isLocalMail(connector) ? checkMail(store, connector, verify) : probeConnector(connector, credentials, fetchFn)).catch((error: unknown): ConnectorRuntimeState => {
      console.error(`Connector ${connector.name} could not be checked`, error);
      return { status: "failed", tools: [], message: "Nora could not check this connector. Refresh to try again." };
    });
    if (checks.get(id) === sequence && store.get(id)?.enabled) setState(id, probe);
  }
  const checkInBackground = (id: string): void => { void check(id); };

  const needsAuth = (id: string): void => { if (states.get(id)?.status !== "needs-auth") setState(id, NEEDS_AUTH); };
  const clientOptions = { store, credentials, onNeedsAuth: needsAuth,
    ...(options.authPrompts ? { authPrompts: options.authPrompts } : {}),
    ...(options.policyGate ? { policyGate: options.policyGate } : {}), ...(fetchFn ? { fetch: fetchFn } : {}) };
  const toolClient = createConnectorToolClient(clientOptions);
  const forgetSession = (id: string): void => { void toolClient.forget(id); };
  const gateway = createConnectorGateway({ ...clientOptions,
    logoFor: (id) => states.get(id)?.logo, toolsFor: (id) => knownTools.get(id) ?? [] });
  /**
   * OAuth connectors that still need sign-in stay attachable so a tool call can open the authorize card; header connectors
   * without credentials cannot be fixed interactively mid-turn and stay out.
   */
  const attachable = (connector: StoredConnector): boolean => {
    if (!connector.enabled) return false;
    const status = states.get(connector.id)?.status ?? "checking";
    if (status === "failed" || status === "disabled") return false;
    if (status === "needs-auth") return connector.auth.kind === "oauth";
    return true;
  };
  const selectionFor = (subject: ConnectorSubject): readonly string[] | undefined => subject.botId ? options.connectorIdsForBot?.(subject) : undefined;
  const availableFor = (connector: StoredConnector, subject: ConnectorSubject): boolean => connectorSelectedFor(connector, subject, selectionFor(subject));
  const usableFor = (subject: ConnectorSubject, only?: readonly string[]): StoredConnector[] =>
    store.list().filter((connector) => attachable(connector) && availableFor(connector, subject) && (!only || only.includes(connector.id)));

  for (const connector of store.list()) if (connector.enabled) checkInBackground(connector.id);

  const authorizationHintsFor = (url: string): ConnectorAuthorizationHints => {
    const entry = galleryEntryForUrl(url);
    return { ...(entry?.scope ? { scope: entry.scope } : {}), ...(entry?.unchallengedSignIn ? { unchallengedSignIn: true } : {}) };
  };

  const callbacks = createOAuthCallbackHost({ preferredPort: options.callbackPort ?? CONNECTOR_OAUTH_CALLBACK_PORT });

  async function runSignIn(connector: StoredConnector, signal: AbortSignal, openAuthorization: (url: string) => Promise<void>): Promise<void> {
    const callback = await callbacks.open();
    try {
      const client = new ConnectorOAuthClient(store, connector, { redirectUrl: callback.redirectUrl,
        openAuthorization: async (url) => {
          if (!isAllowedConnectorUrl(url.href)) throw new Error("The server's sign-in page is not a secure address.");
          await openAuthorization(url.href);
        } });
      // Listen before the browser opens: the redirect can return before auth() does.
      const waiting = new AbortController();
      const stop = () => waiting.abort(signal.reason);
      signal.addEventListener("abort", stop, { once: true });
      const code = callback.waitForCode(client.state(), waiting.signal);
      code.catch(() => undefined);
      try {
        await authorizeConnector(connector.url, client, code, signal, fetchFn, authorizationHintsFor(connector.url));
      } finally {
        signal.removeEventListener("abort", stop);
        waiting.abort(signal.aborted ? signal.reason : new ConnectorSignInStopped("cancelled", "The sign-in finished."));
      }
    } finally {
      await callback.close();
    }
  }

  return {
    list,
    async create(request: ConnectorInput) {
      const input = connectorInputSchema.parse(request);
      if (input.auth.kind === "apple" && process.platform !== "darwin") throw new Error("Apple Mail requires macOS.");
      const { auth, secrets } = storedAuth(input.auth);
      const connector: StoredConnector = { id: options.nextId(), name: input.name, url: input.url, enabled: true,
        serverName: uniqueServerName(input.name, new Set(store.list().map((entry) => entry.serverName))),
        auth, access: input.access ?? CONNECTOR_ACCESS_ALL };
      store.add(connector, secrets);
      void check(connector.id, true);
      return list();
    },
    async setEnabled(id, enabled) {
      existing(id);
      store.update(id, { enabled });
      if (enabled) checkInBackground(id); else { signIns.get(id)?.abort(new ConnectorSignInStopped("cancelled")); forgetSession(id); checks.set(id, (checks.get(id) ?? 0) + 1); states.delete(id); publish(); }
      return list();
    },
    async setAccess(id, access) {
      existing(id);
      store.update(id, { access });
      publish();
      return list();
    },
    async remove(id) {
      signIns.get(id)?.abort(new ConnectorSignInStopped("cancelled", "The connector was removed."));
      forgetSession(id);
      store.remove(id);
      states.delete(id); checks.delete(id); knownTools.delete(id);
      publish();
      return list();
    },
    async signIn(id, elsewhere) {
      const connector = existing(id);
      if (connector.auth.kind !== "oauth" && connector.auth.kind !== "microsoft") throw new Error("This connector uses a fixed header and has no sign-in.");
      if (elsewhere && connector.auth.kind === "microsoft") throw new Error("This account can only be signed in on the computer itself.");
      signIns.get(id)?.abort(new ConnectorSignInStopped("replaced"));
      const controller = new AbortController();
      signIns.set(id, controller);
      const timer = setTimeout(() => controller.abort(new ConnectorSignInStopped("timed-out")), SIGN_IN_TIMEOUT_MS);
      const cancel = (): void => controller.abort(new ConnectorSignInStopped("cancelled"));
      elsewhere?.signal.addEventListener("abort", cancel, { once: true });
      try {
        // An explicit sign-in always starts fresh, so the browser opens even when old tokens are still stored.
        store.updateSecrets(id, { tokens: undefined, discovery: undefined });
        if (connector.auth.kind === "microsoft") await microsoftMail(store, id, connector.auth.account, controller.signal);
        else await runSignIn(connector, controller.signal, elsewhere?.openAuthorization ?? options.openExternal);
        store.updateSecrets(id, { requiresSignIn: undefined });
      }
      catch (error) {
        const stopped = controller.signal.reason instanceof ConnectorSignInStopped ? controller.signal.reason.reason : null;
        const message = stopped === "timed-out" ? `Sign-in to ${connector.name} timed out. Try again.`
          : `Sign-in to ${connector.name} did not complete: ${connectorConnectionError(error, connector.url) ?? errorText(error)}`;
        // A replaced sign-in leaves the connector's state to the newer one, which is still running.
        if (store.get(id) && stopped !== "replaced") setState(id, { ...NEEDS_AUTH, message });
        throw new Error(message);
      } finally {
        clearTimeout(timer);
        elsewhere?.signal.removeEventListener("abort", cancel);
        if (signIns.get(id) === controller) signIns.delete(id);
      }
      await check(id);
      options.authPrompts?.signedIn(id);
      return list();
    },
    completeSignIn: (callbackUrl) => callbacks.deliver(callbackUrl),
    async signOut(id) {
      const connector = existing(id);
      signIns.get(id)?.abort(new ConnectorSignInStopped("cancelled", "Signed out."));
      if (connector.auth.kind === "microsoft") store.updateSecrets(id, { microsoftCache: undefined });
      else credentials.requireSignIn(connector);
      forgetSession(id);
      checks.set(id, (checks.get(id) ?? 0) + 1);
      setState(id, NEEDS_AUTH);
      return list();
    },
    async refresh(id) {
      const targets = id ? [existing(id)] : store.list().filter((connector) => connector.enabled);
      await Promise.all(targets.map((connector) => check(connector.id, true)));
      return list();
    },
    endpoints: (subject, only, conversationIds) => Promise.all(usableFor(subject, only).map((connector) => gateway.endpoint(connector, conversationIds))),
    activeCount: (subject, only) => usableFor(subject, only).length,
    tools: {
      call(connectorId, tool, args, { subject, caller }) {
        const connector = store.get(connectorId);
        if (!connector?.enabled || !availableFor(connector, subject)) return Promise.reject(new ConnectorToolError("unavailable", "This connector is not available here."));
        return toolClient.callTool(connectorId, tool, args, caller);
      },
      available: (subject) => availableConnectors(store.list(), subject, selectionFor(subject)).map(view)
    },
    async close() {
      for (const controller of signIns.values()) controller.abort(new ConnectorSignInStopped("cancelled", "Nora is closing."));
      await Promise.all([gateway.close(), toolClient.close(), callbacks.close()]);
      await network?.close();
    }
  };
}
