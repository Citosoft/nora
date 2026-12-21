import path from "node:path";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { orgRefSchema } from "@shared/org-server/gateway";
import { serverOriginSchema } from "@shared/org-server/serverTokens";
import { NORA_CLOUD_ORG_SERVER_URL } from "@shared/org-server/constants";
import { createJsonFileStore } from "@main/helpers/jsonFileStore";
import type { JsonFileStore } from "@main/types/jsonFileStore.types";
import type { OrgServerState } from "@main/types/org-server/service.types";

const MAX_STORED_SERVERS = 20;

/** Self-hosted org servers the user added, in `org-servers.json` under the state directory. */
export function createOrgServerStore(
  directory: string,
  onReadError: (error: unknown) => void,
  cloudOrigin: string = NORA_CLOUD_ORG_SERVER_URL
): JsonFileStore<OrgServerState> {
  const schema = z.object({
    version: z.literal(1),
    servers: z.array(z.object({ origin: serverOriginSchema, name: z.string().trim().min(1).max(120) }))
      .transform((servers) => servers.filter((server) => server.origin !== cloudOrigin).slice(0, MAX_STORED_SERVERS)),
    activeOrg: orgRefSchema.nullable().catch(null).default(null)
  });
  return createJsonFileStore<OrgServerState>({
    path: path.join(directory, "org-servers.json"),
    nextId: randomUUID,
    empty: { version: 1, servers: [], activeOrg: null },
    normalize: (value) => schema.parse(value),
    onReadError
  });
}
