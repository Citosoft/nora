import { randomUUID } from "node:crypto";
import { z } from "zod";
import { createJsonFileStore } from "@main/helpers/jsonFileStore";
import type { ServerAddresses } from "@main/types/remote-runtimes/serverSetup.types";
import { installationIdSchema } from "@shared/remote-access/directory";
import { sshServerTargetSchema } from "@shared/remote-access/remoteRuntimes";

const addressesSchema = z.record(installationIdSchema, sshServerTargetSchema);

/** The SSH address each server was last set up through from this computer, so updating it need not ask again. */
export function createServerAddresses(path: string): ServerAddresses {
  const store = createJsonFileStore({ path, empty: {}, nextId: randomUUID, normalize: (value) => addressesSchema.parse(value) });
  let known: z.infer<typeof addressesSchema> = {};
  const loaded = store.load().then((saved) => { known = saved; });
  return {
    get: (runtimeId) => known[runtimeId] ?? null,
    async set(runtimeId, target) {
      await loaded;
      known = { ...known, [runtimeId]: target };
      await store.save(known);
    }
  };
}
