import { NORA_CLOUD_ORG_SERVER_URL, ORG_SERVER_THREAD_PATH, THREAD_APP_LINK_PREFIX } from "./constants";
import { orgIdSchema } from "./organizations";
import { normalizeServerOrigin } from "./serverTokens";
import { sharedThreadIdSchema } from "./threads";
import type { ThreadLink } from "@shared/types/org-server/threadLinks.types";

/**
 * Shared thread links in two equivalent forms:
 * - web (for chat/email sharing): `<server>/thread/<orgId>/<threadId>`
 * - app (opened by the web page): `nora://thread/<orgId>/<threadId>` (plus `?server=<origin>` when self-hosted).
 */
export function buildThreadWebLink(link: ThreadLink): string {
  return `${link.server}${ORG_SERVER_THREAD_PATH}/${link.orgId}/${link.threadId}`;
}

export function buildThreadAppLink(link: ThreadLink): string {
  const path = `${THREAD_APP_LINK_PREFIX}/${link.orgId}/${link.threadId}`;
  return link.server === NORA_CLOUD_ORG_SERVER_URL
    ? path
    : `${path}?${new URLSearchParams({ server: link.server }).toString()}`;
}

/** Parses `nora://thread/<orgId>/<threadId>[?server=...]` deep links. */
export function parseThreadAppLink(value: string): ThreadLink | null {
  const trimmed = value.trim();
  if (trimmed.includes("#") || !trimmed.startsWith(`${THREAD_APP_LINK_PREFIX}/`)) return null;
  const [path = "", query = "", ...extra] = trimmed.slice(THREAD_APP_LINK_PREFIX.length + 1).split("?");
  if (extra.length > 0) return null;
  const params = new URLSearchParams(query);
  if ([...params.keys()].some((key) => key !== "server") || params.getAll("server").length > 1) return null;
  const server = normalizeServerOrigin(params.get("server") ?? NORA_CLOUD_ORG_SERVER_URL);
  if (!server) return null;
  const segments = path.split("/");
  if (segments.length !== 2) return null;
  const orgId = orgIdSchema.safeParse(segments[0]);
  const threadId = sharedThreadIdSchema.safeParse(segments[1]);
  if (!orgId.success || !threadId.success) return null;
  return { server, orgId: orgId.data, threadId: threadId.data };
}
