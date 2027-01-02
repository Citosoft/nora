import type { Connector } from "@shared/types/connectors/connectors.types";
import type { ConnectorGalleryEntry } from "@shared/types/connectors/gallery.types";
import type { ConnectorService } from "@main/types/connectors/connectors.types";
import { needsOwnClient } from "@shared/connectors/gallery";
import { availableBundledFamilies } from "./bundledClients";

const sameServer = (a: string, b: string): boolean => a.replace(/\/+$/, "") === b.replace(/\/+$/, "");

export const connectorForUrl = (connectors: readonly Connector[], url: string): Connector | undefined => connectors.find((connector) => sameServer(connector.url, url));

/** Why a gallery service cannot be added by signing in alone: it asks for mail credentials, or for an OAuth app of the user's own. */
export function gallerySetupNeeds(entry: ConnectorGalleryEntry): "mail-credentials" | "own-client" | null {
  if (entry.registration === "local") return "mail-credentials";
  return needsOwnClient(entry, availableBundledFamilies()) ? "own-client" : null;
}

/** Adds a connector that signs in through the browser, and returns it. */
export async function createOAuthConnector(connectors: Pick<ConnectorService, "list" | "create">, { name, url }: { name: string; url: string }): Promise<Connector> {
  const before = new Set(connectors.list().map(({ id }) => id));
  const created = (await connectors.create({ name, url, auth: { kind: "oauth" } })).find(({ id }) => !before.has(id));
  if (!created) throw new Error("The connector was not saved.");
  return created;
}
