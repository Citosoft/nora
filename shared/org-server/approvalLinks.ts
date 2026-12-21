import { approvalIdSchema } from "./approvals";
import { APPROVE_APP_LINK_PREFIX, NORA_CLOUD_ORG_SERVER_URL, ORG_SERVER_APPROVE_PATH } from "./constants";
import { orgIdSchema } from "./organizations";
import { normalizeServerOrigin } from "./serverTokens";
import type { ApprovalLink } from "@shared/types/org-server/approvalLinks.types";

/**
 * Approval links in two equivalent forms:
 * - web (for Slack/Teams notifications): `<server>/approve/<orgId>/<approvalId>`
 * - app (opened by the web page): `nora://approve/<orgId>/<approvalId>` (plus `?server=<origin>` when self-hosted).
 */
export function buildApprovalWebLink(link: ApprovalLink): string {
  return `${link.server}${ORG_SERVER_APPROVE_PATH}/${link.orgId}/${link.approvalId}`;
}

export function buildApprovalAppLink(link: ApprovalLink): string {
  const path = `${APPROVE_APP_LINK_PREFIX}/${link.orgId}/${link.approvalId}`;
  return link.server === NORA_CLOUD_ORG_SERVER_URL
    ? path
    : `${path}?${new URLSearchParams({ server: link.server }).toString()}`;
}

/** Parses `nora://approve/<orgId>/<approvalId>[?server=...]` deep links. */
export function parseApprovalAppLink(value: string): ApprovalLink | null {
  const trimmed = value.trim();
  if (trimmed.includes("#") || !trimmed.startsWith(`${APPROVE_APP_LINK_PREFIX}/`)) return null;
  const [path = "", query = "", ...extra] = trimmed.slice(APPROVE_APP_LINK_PREFIX.length + 1).split("?");
  if (extra.length > 0) return null;
  const params = new URLSearchParams(query);
  if ([...params.keys()].some((key) => key !== "server") || params.getAll("server").length > 1) return null;
  const server = normalizeServerOrigin(params.get("server") ?? NORA_CLOUD_ORG_SERVER_URL);
  if (!server) return null;
  const segments = path.split("/");
  if (segments.length !== 2) return null;
  const orgId = orgIdSchema.safeParse(segments[0]);
  const approvalId = approvalIdSchema.safeParse(segments[1]);
  if (!orgId.success || !approvalId.success) return null;
  return { server, orgId: orgId.data, approvalId: approvalId.data };
}
