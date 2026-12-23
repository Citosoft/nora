import { WorkerEntrypoint } from "cloudflare:workers";
import type { CatchUpResult } from "../types/directory.types";
import type { OrgWorkerBindings } from "../types/env.types";

/**
 * Adds organisations created before the directory existed. It has no web address: only a service binding in the
 * operator's own Cloudflare account reaches it, which is how `directory/catchUp.mjs` runs it.
 */
export class DirectoryCatchUp extends WorkerEntrypoint<OrgWorkerBindings> {
  /** `objectIds` are the `OrgHub` object IDs Cloudflare lists, since nothing else knows every organisation. */
  addOrganisations(objectIds: readonly string[]): Promise<CatchUpResult[]> {
    const hubs = this.env.ORG_HUB;
    return Promise.all(objectIds.map((id) => hubs.get(hubs.idFromString(id)).addToDirectory()));
  }
}
