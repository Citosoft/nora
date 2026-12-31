import { useEffect } from "react";
import { subscribeToBotChanges } from "@/state/botSettingsChanges";
import type { RemoteBot } from "@shared/types/remote-access/runtimeApi.types";
import type { RuntimeSession } from "@shared/types/remote-access/client/runtimeSession.types";
import { affectsSummaries } from "@/state/eventRelevance";
import { useSessionResource } from "./useSessionResource";

/** The bots that can be chatted with on this computer; refreshed when conversations change so a new chat shows up at once. */
export function useBots(session: RuntimeSession | null) {
  const resource = useSessionResource<RemoteBot[]>(session, (client) => client.bots(), { key: "bots", isAffectedBy: affectsSummaries });
  useEffect(() => session ? subscribeToBotChanges(session.runtimeId, resource.refresh) : undefined, [session, resource.refresh]);
  return resource;
}
