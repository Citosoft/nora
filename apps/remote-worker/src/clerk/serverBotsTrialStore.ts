import { z } from "zod";
import type { ClerkPrivateMetadataApi } from "../types/directoryStore.types";
import type { ServerBotsTrialStore } from "../types/plan.types";

/** Private metadata key holding when the account's trial of bots on servers began. */
export const SERVER_BOTS_TRIAL_METADATA_KEY = "noraServerBotsTrial";

const storedTrialSchema = z.object({ [SERVER_BOTS_TRIAL_METADATA_KEY]: z.object({ startedAt: z.string().datetime() }) });

export function createServerBotsTrialStore(api: ClerkPrivateMetadataApi): ServerBotsTrialStore {
  return {
    async read(userId) {
      const stored = storedTrialSchema.safeParse(await api.readPrivateMetadata(userId));
      return stored.success ? new Date(stored.data[SERVER_BOTS_TRIAL_METADATA_KEY].startedAt) : null;
    },
    async start(userId, at) {
      await api.mergePrivateMetadata(userId, { [SERVER_BOTS_TRIAL_METADATA_KEY]: { startedAt: at.toISOString() } });
    }
  };
}
