import type { ConnectorAuthPrompt } from "@shared/types/connectors/authPrompt.types";
import type { RemoteConnectorsResponse } from "@shared/types/remote-access/connectors.types";
import type { ConnectorConnection, ConnectorTarget } from "@/types/connectors.types";

/** What connectors are asking in a chat, its bots' own threads included, oldest first. */
export function promptsFor(state: RemoteConnectorsResponse | null, conversationId: string): ConnectorAuthPrompt[] {
  return state?.prompts.filter((prompt) => prompt.conversationIds.includes(conversationId)) ?? [];
}

export function connectionOf(state: RemoteConnectorsResponse | null, target: ConnectorTarget): ConnectorConnection {
  const connector = state?.connectors.find((entry) => target.kind === "connector" ? entry.id === target.connectorId : entry.galleryId === target.galleryId) ?? null;
  return { connector, signIn: state?.signIns.find(({ connectorId }) => connectorId === connector?.id)?.state ?? null };
}

/** How soon to ask the computer again: it does not announce connector changes. Null while nothing is expected. */
export function connectorPollDelay(state: RemoteConnectorsResponse | null, working: boolean): number | null {
  if (state?.signIns.some(({ state: { status } }) => status === "starting" || status === "checking")) return 1_000;
  if (working || state?.prompts.length || state?.signIns.some(({ state: { status } }) => status === "waiting")) return 4_000;
  return null;
}
