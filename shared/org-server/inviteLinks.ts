import { INVITE_APP_LINK_PREFIX, NORA_CLOUD_ORG_SERVER_URL, ORG_SERVER_JOIN_PATH } from "./constants";
import { inviteLinkSchema } from "./organizations";
import { normalizeServerOrigin } from "./serverTokens";
import type { InviteLink } from "@shared/types/org-server/organizations.types";

/**
 * Invite links in two equivalent forms:
 * - web, for sharing: `<server>/join/<orgId>/<code>`, served by the org server, e.g.
 *   `https://teams.withnora.run/join/…` for Nora Cloud or `https://nora.acme.com/join/…` when self-hosted;
 * - app, which the join page opens: `nora://join/<orgId>/<code>`, plus `?server=<origin>` unless it is Nora Cloud.
 */
export function buildInviteLink(link: InviteLink): string {
  return `${link.server}${ORG_SERVER_JOIN_PATH}/${link.orgId}/${link.code}`;
}

export function buildInviteAppLink(link: InviteLink): string {
  const path = `${INVITE_APP_LINK_PREFIX}/${link.orgId}/${link.code}`;
  return link.server === NORA_CLOUD_ORG_SERVER_URL ? path : `${path}?${new URLSearchParams({ server: link.server }).toString()}`;
}

/** Parses either form, pasted or opened; null when it is not a valid Nora invite. */
export function parseInviteLink(value: string): InviteLink | null {
  const trimmed = value.trim();
  if (trimmed.includes("#")) return null;
  return trimmed.startsWith(`${INVITE_APP_LINK_PREFIX}/`) ? parseAppLink(trimmed) : parseWebLink(trimmed);
}

function parseAppLink(value: string): InviteLink | null {
  const [path = "", query = "", ...extra] = value.slice(INVITE_APP_LINK_PREFIX.length + 1).split("?");
  if (extra.length > 0) return null;
  const params = new URLSearchParams(query);
  if ([...params.keys()].some((key) => key !== "server") || params.getAll("server").length > 1) return null;
  return fromParts(params.get("server") ?? NORA_CLOUD_ORG_SERVER_URL, path);
}

function parseWebLink(value: string): InviteLink | null {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return null;
  }
  const server = normalizeServerOrigin(url.origin);
  if (server === null || url.search !== "" || !url.pathname.startsWith(`${ORG_SERVER_JOIN_PATH}/`)) return null;
  return fromParts(server, url.pathname.slice(ORG_SERVER_JOIN_PATH.length + 1));
}

function fromParts(server: string, path: string): InviteLink | null {
  const segments = path.split("/");
  if (segments.length !== 2) return null;
  const parsed = inviteLinkSchema.safeParse({ server, orgId: segments[0], code: segments[1] });
  return parsed.success ? parsed.data : null;
}
