import { CONNECTOR_GALLERY } from "./gallery";
import type { ConnectorGalleryEntry } from "@shared/types/connectors/gallery.types";

const offerLine = (name: string) => `Connect ${name}`;

export const CHAT_CONNECTOR_GUIDANCE = "In a chat (report_activity available), when asked to set up a listed service, show its Connect card. "
  + "End your reply with a separate plain line per service, exactly like '" + offerLine("GitHub") + "' without quotes, bullets or punctuation. "
  + "The user clicks Connect to start setup, including any OAuth app details. Leave adding and signing in to that button. Never request credentials in chat. "
  + "Supported services: " + CONNECTOR_GALLERY.map(entry => entry.name).join(", ") + ".";

const offers = new Map(CONNECTOR_GALLERY.flatMap(entry => [entry.name, entry.id].map(name => [offerLine(name).toLowerCase(), entry] as const)));

/** Only explicit trailing offers can select a preset. A reply never supplies the endpoint or logo. */
export function chatConnectorOffers(text: string) {
  if (!/connect /i.test(text)) return undefined;
  const lines = text.trimEnd().split("\n");
  const entries = new Set<ConnectorGalleryEntry>();
  while (lines.length) {
    const line = lines.at(-1)?.trimEnd() ?? "";
    if (line) {
      const entry = offers.get(line.toLowerCase());
      if (!entry) break;
      entries.add(entry);
    }
    lines.pop();
  }
  return entries.size ? { body: lines.join("\n"), services: [...entries].reverse() } : undefined;
}
