import { requestConnectorSignIn } from "@main/connectors/authPrompts";
import { availableBundledFamilies } from "@main/connectors/bundledClients";
import { CONNECTOR_GALLERY, needsOwnClient } from "@shared/connectors/gallery";
import type { Connector } from "@shared/types/connectors/connectors.types";
import type { ConnectorGalleryEntry } from "@shared/types/connectors/gallery.types";
import type { NoraConnectorGalleryInfo, NoraConnectorInfo, NoraConnectorOperations } from "@main/types/nora-tools/noraTools.types";
import type { NoraConnectorOptions } from "@main/types/nora-tools/operations.types";

const SETTINGS_PATH = "Settings → MCP Servers → Add connector";

export function toConnectorInfo(connector: Connector): NoraConnectorInfo {
  return { id: connector.id, name: connector.name, status: connector.status, enabled: connector.enabled, toolCount: connector.tools.length,
    ...(connector.message ? { message: connector.message } : {}) };
}

function toGalleryInfo(entry: ConnectorGalleryEntry): NoraConnectorGalleryInfo {
  return { id: entry.id, name: entry.name, summary: entry.summary, category: entry.category, needsOwnClient: needsOwnClient(entry, availableBundledFamilies()),
    ...(entry.setup ? { setupNote: entry.setup.note } : {}) };
}

/**
 * A server that cannot register Nora as an OAuth client leaves the connector added but unusable. Say so plainly, with the way forward,
 * so the model neither retries nor asks for the user's secrets in chat.
 */
function signInFailure(connector: Connector, error: unknown): Error {
  const message = error instanceof Error ? error.message : "The sign-in did not complete.";
  if (!/dynamic client registration/i.test(message)) return error instanceof Error ? error : new Error(message);
  return new Error(`${connector.name} does not support automatic sign-in registration, so Nora cannot sign in for you. The user needs to create an OAuth app with the service `
    + `and add it in ${SETTINGS_PATH} with its client ID and secret. Remove this unusable connector first with remove_connector (id ${connector.id}), then guide them through it.`);
}

const sameServer = (a: string, b: string): boolean => a.replace(/\/+$/, "") === b.replace(/\/+$/, "");

function must(connectors: readonly Connector[], id: string): Connector {
  const connector = connectors.find((entry) => entry.id === id);
  if (!connector) throw new Error("That connector no longer exists. Call list_connectors for the ids.");
  return connector;
}

export function formatConnectorList({ connectors, available }: ReturnType<NoraConnectorOperations["list"]>): string {
  const added = connectors.length
    ? connectors.map((entry) => `- ${entry.name} (id ${entry.id}; ${entry.status}${entry.enabled ? "" : ", off"}; ${entry.toolCount} tools${entry.message ? `; ${entry.message}` : ""})`).join("\n")
    : "No connectors are added yet.";
  const gallery = available.length
    ? available.map((entry) => `- ${entry.name} [${entry.id}] (${entry.category}): ${entry.summary}${entry.needsOwnClient ? ` Needs your own OAuth app. Offer the Connect card in chat or use ${SETTINGS_PATH}.` : ""}`).join("\n")
    : "Every gallery service is already added.";
  return `Connectors:\n${added}\n\nAvailable to add:\n${gallery}`;
}

/**
 * Connectors Nora manages for the user. Only OAuth servers are added here: a header-based connector needs a key, and keys
 * never pass through chat, so those and services needing their own OAuth app stay in Settings.
 */
export function createConnectorOperations({ connectors, connectorAuthPrompts }: NoraConnectorOptions): NoraConnectorOperations {
  return {
    list() {
      const added = connectors.list();
      return { connectors: added.map(toConnectorInfo),
        available: CONNECTOR_GALLERY.filter((entry) => !added.some((connector) => sameServer(connector.url, entry.url))).map(toGalleryInfo) };
    },
    async add(input) {
      const entry = "galleryId" in input ? CONNECTOR_GALLERY.find((candidate) => candidate.id === input.galleryId) : undefined;
      if ("galleryId" in input && !entry) throw new Error("That is not a gallery service. Call list_connectors for the ids, or pass a name and url.");
      if (entry?.registration === "local") throw new Error(`Offer the Connect card for ${entry.name} or add it in ${SETTINGS_PATH}. Never ask for mail credentials in chat.`);
      if (entry && needsOwnClient(entry, availableBundledFamilies())) throw new Error(`${entry.name} needs an OAuth app of the user's own. ${entry.setup?.note ?? ""} `
        + `Ask them to add it in ${SETTINGS_PATH}${entry.setup ? ` (setup guide: ${entry.setup.url})` : ""}.`);
      const target = entry ?? (input as { name: string; url: string });
      const before = connectors.list();
      if (before.some((connector) => sameServer(connector.url, target.url))) throw new Error(`${target.name} is already added. Call list_connectors for its id.`);
      const after = await connectors.create({ name: target.name, url: target.url, auth: { kind: "oauth" } });
      const created = after.find((connector) => !before.some((previous) => previous.id === connector.id));
      if (!created) throw new Error("The connector was not saved.");
      return toConnectorInfo(created);
    },
    async signIn(id, { conversation, chat }, signal) {
      const connector = must(connectors.list(), id);
      if (chat) {
        if (connector.auth.kind !== "oauth") throw new Error("This connector uses a fixed header and has no sign-in.");
        // Only the user's Authorize action starts OAuth. The connector service settles this prompt after sign-in.
        const outcome = await requestConnectorSignIn(connectorAuthPrompts, connector, [conversation.id, chat.id], signal);
        if (outcome.kind === "declined") throw new Error("The user declined sign-in. Do not ask again unless requested.");
        if (outcome.kind === "unanswered") throw new Error("Sign-in was cancelled or timed out. Wait for the user to retry.");
        return toConnectorInfo(must(connectors.list(), id));
      }
      try { return toConnectorInfo(must(await connectors.signIn(id), id)); }
      catch (error) { throw signInFailure(connector, error); }
    },
    async update(id, enabled) {
      const list = enabled === undefined ? await connectors.refresh(id) : await connectors.setEnabled(id, enabled);
      return toConnectorInfo(must(list, id));
    },
    async remove(id) {
      const name = must(connectors.list(), id).name;
      await connectors.remove(id);
      return name;
    }
  };
}
