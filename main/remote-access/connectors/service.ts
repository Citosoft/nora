import { connectorForUrl, createOAuthConnector, gallerySetupNeeds } from "@main/connectors/oauthSetup";
import { answerConnectorPrompt } from "@main/connectors/promptAnswers";
import { CONNECTOR_GALLERY, galleryEntryForUrl } from "@shared/connectors/gallery";
import { localMailUrl } from "@shared/connectors/mail";
import type { RemoteConnectorSignIn, RemoteConnectors, RemoteConnectorsDeps } from "@main/types/remote-access/connectors.types";
import type { Connector } from "@shared/types/connectors/connectors.types";
import type { RemoteConnector, RemoteConnectorsResponse } from "@shared/types/remote-access/connectors.types";
import { RuntimeFailure } from "../http/failure";

/** Mail Nora serves itself is set up with a password or on the computer's own screen. */
const canSignIn = ({ auth, url }: Connector): boolean => auth.kind === "oauth" && !localMailUrl.safeParse(url).success;

const describe = (connector: Connector): RemoteConnector => ({ id: connector.id, name: connector.name, serverName: connector.serverName,
  galleryId: galleryEntryForUrl(connector.url)?.id ?? null, status: connector.status, message: connector.message ?? null, canSignIn: canSignIn(connector) });

/** The secret that ties a returning browser to the sign-in that opened it; null for anything that is not an address. */
function stateOf(address: string): string | null {
  return URL.canParse(address) ? new URL(address).searchParams.get("state") : null;
}

export function createRemoteConnectors({ connectors, prompts }: RemoteConnectorsDeps): RemoteConnectors {
  const signIns = new Map<string, RemoteConnectorSignIn>();

  const answer = (): RemoteConnectorsResponse => {
    const current = connectors.list();
    // One that failed here may have been finished or removed on the computer since.
    for (const [connectorId, { state }] of signIns) {
      const connector = current.find(({ id }) => id === connectorId);
      if (state.status === "failed" && (!connector || connector.status === "connected")) signIns.delete(connectorId);
    }
    return { prompts: [...prompts.pending()], connectors: current.map(describe), signIns: [...signIns].map(([connectorId, { state }]) => ({ connectorId, state })) };
  };

  const start = (connectorId: string): void => {
    const connector = connectors.list().find(({ id }) => id === connectorId);
    if (!connector) throw new RuntimeFailure("not-found", "This connector no longer exists.");
    if (!canSignIn(connector)) throw new RuntimeFailure("unavailable", `${connector.name} can only be connected in Nora on the computer.`);
    // Starting over would throw away a sign-in that works.
    if (connector.status === "connected") return;
    signIns.get(connectorId)?.controller.abort();
    const entry: RemoteConnectorSignIn = { state: { status: "starting" }, controller: new AbortController() };
    signIns.set(connectorId, entry);
    connectors.signIn(connectorId, { signal: entry.controller.signal, openAuthorization: async (url) => { entry.state = { status: "waiting", url }; } }).then(
      () => { if (signIns.get(connectorId) === entry) signIns.delete(connectorId); },
      (error: unknown) => {
        if (entry.controller.signal.aborted) { if (signIns.get(connectorId) === entry) signIns.delete(connectorId); return; }
        entry.state = { status: "failed", message: error instanceof Error && error.message ? error.message : `${connector.name} could not be connected. Try again.` };
      });
  };

  const connect = async (galleryId: string): Promise<void> => {
    const service = CONNECTOR_GALLERY.find(({ id }) => id === galleryId);
    if (!service) throw new RuntimeFailure("not-found", "Nora on this computer does not know this service.");
    const needs = gallerySetupNeeds(service);
    const existing = connectorForUrl(connectors.list(), service.url);
    if (!existing && needs) {
      throw new RuntimeFailure("unavailable", needs === "own-client" ? `${service.name} needs an OAuth app of your own. Add it in Nora on the computer, in Settings → MCP Servers.`
        : `${service.name} needs your mail details. Add it in Nora on the computer, in Settings → MCP Servers.`);
    }
    start((existing ?? await createOAuthConnector(connectors, service)).id);
  };

  const finish = (connectorId: string, callbackUrl: string): void => {
    const entry = signIns.get(connectorId);
    if (entry?.state.status !== "waiting") throw new RuntimeFailure("conflict", "This sign-in is no longer waiting. Start it again.");
    const state = stateOf(callbackUrl);
    if (!state || state !== stateOf(entry.state.url) || !connectors.completeSignIn(callbackUrl)) {
      throw new RuntimeFailure("invalid", "That address is not from this sign-in. Copy the whole address of the last page, which starts with http://127.0.0.1.");
    }
    entry.state = { status: "checking" };
  };

  return {
    async handle(request) {
      switch (request.kind) {
        case "list": break;
        case "answer": {
          const problem = answerConnectorPrompt(prompts, request.answer);
          if (problem) throw new RuntimeFailure("conflict", problem);
          break;
        }
        case "connect": await connect(request.galleryId); break;
        case "sign-in": start(request.connectorId); break;
        case "finish-sign-in": finish(request.connectorId, request.callbackUrl); break;
        case "cancel-sign-in":
          signIns.get(request.connectorId)?.controller.abort();
          signIns.delete(request.connectorId);
          break;
      }
      return answer();
    },
    close() { for (const { controller } of signIns.values()) controller.abort(); }
  };
}
