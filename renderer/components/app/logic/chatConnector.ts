import { galleryEntryForUrl, needsOwnClient } from "@shared/connectors/gallery";
import type { Connector } from "@shared/types/connectors/connectors.types";
import type { ConnectorGalleryEntry } from "@shared/types/connectors/gallery.types";

/** Prefer a working account. A legacy OAuth entry without a required client cannot sign in. */
export function chatConnector(service: ConnectorGalleryEntry, connectors: readonly Connector[], bundledFamilies: readonly string[]) {
  const matches = connectors.filter(connector => galleryEntryForUrl(connector.url)?.id === service.id);
  return matches.find(connector => connector.status === "connected")
    ?? matches.find(connector => !needsOwnClient(service, bundledFamilies) || connector.auth.kind !== "oauth" || connector.auth.customClient);
}
