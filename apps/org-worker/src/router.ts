import { ORG_SERVER_APPROVE_PATH, ORG_SERVER_DISCOVERY_PATH, ORG_SERVER_JOIN_PATH, ORG_SERVER_THREAD_PATH } from "@shared/org-server/constants";
import { PLUS_API_PREFIX } from "@shared/org-server/actions";
import { WEB_ADMIN_PATH } from "@shared/org-server/webAdmin";
import type { OrgRoute, RouteMatch } from "./types/router.types";

type Params = readonly string[];
type RouteTable = Readonly<Record<string, (params: Params) => OrgRoute>>;

/**
 * Each pattern is the path below `/v1/orgs` with `*` for an ID segment; the table maps methods to routes, passing
 * the raw IDs in order. IDs are validated after authentication.
 */
const PATTERNS: ReadonlyArray<readonly [string, RouteTable]> = [
  ["", { GET: () => ({ kind: "list-orgs" }), POST: () => ({ kind: "create-org" }) }],
  ["*", {
    GET: ([o]) => ({ kind: "org-detail", rawOrgId: at(o) }),
    PATCH: ([o]) => ({ kind: "rename-org", rawOrgId: at(o) }),
    DELETE: ([o]) => ({ kind: "delete-org", rawOrgId: at(o) })
  }],
  ["*/billing", { GET: ([o]) => ({ kind: "get-billing", rawOrgId: at(o) }) }],
  ["*/billing/checkout", { POST: ([o]) => ({ kind: "open-checkout", rawOrgId: at(o) }) }],
  ["*/billing/portal", { POST: ([o]) => ({ kind: "open-billing-portal", rawOrgId: at(o) }) }],
  ["*/members/*", {
    PATCH: ([o, u]) => ({ kind: "update-member", rawOrgId: at(o), rawUserId: at(u) }),
    DELETE: ([o, u]) => ({ kind: "remove-member", rawOrgId: at(o), rawUserId: at(u) })
  }],
  ["*/invites", { GET: ([o]) => ({ kind: "list-invites", rawOrgId: at(o) }), POST: ([o]) => ({ kind: "create-invite", rawOrgId: at(o) }) }],
  ["*/invites/*", { DELETE: ([o, i]) => ({ kind: "revoke-invite", rawOrgId: at(o), rawInviteId: at(i) }) }],
  ["*/join", { POST: ([o]) => ({ kind: "join", rawOrgId: at(o) }) }],
  ["*/join/preview", { POST: ([o]) => ({ kind: "preview-invite", rawOrgId: at(o) }) }],
  ["*/library", { GET: ([o]) => ({ kind: "list-library", rawOrgId: at(o) }), POST: ([o]) => ({ kind: "publish", rawOrgId: at(o) }) }],
  ["*/library/*", {
    GET: ([o, i]) => ({ kind: "library-item", rawOrgId: at(o), rawItemId: at(i) }),
    DELETE: ([o, i]) => ({ kind: "remove-library-item", rawOrgId: at(o), rawItemId: at(i) })
  }],
  ["*/library/*/versions/*", { GET: ([o, i, v]) => ({ kind: "library-version", rawOrgId: at(o), rawItemId: at(i), rawVersion: at(v) }) }],
  ["*/library/*/installs", { POST: ([o, i]) => ({ kind: "record-install", rawOrgId: at(o), rawItemId: at(i) }) }],
  ["*/approvals", { GET: ([o]) => ({ kind: "list-approvals", rawOrgId: at(o) }), POST: ([o]) => ({ kind: "create-approval", rawOrgId: at(o) }) }],
  ["*/approvals/*", { GET: ([o, a]) => ({ kind: "get-approval", rawOrgId: at(o), rawApprovalId: at(a) }) }],
  ["*/approvals/*/respond", { POST: ([o, a]) => ({ kind: "respond-approval", rawOrgId: at(o), rawApprovalId: at(a) }) }],
  ["*/approvals/*/cancel", { POST: ([o, a]) => ({ kind: "cancel-approval", rawOrgId: at(o), rawApprovalId: at(a) }) }],
  ["*/policy", { GET: ([o]) => ({ kind: "get-policy", rawOrgId: at(o) }), PATCH: ([o]) => ({ kind: "update-policy", rawOrgId: at(o) }) }],
  ["*/usage", { POST: ([o]) => ({ kind: "ingest-usage", rawOrgId: at(o) }) }],
  ["*/usage/summary", { GET: ([o]) => ({ kind: "usage-summary", rawOrgId: at(o) }) }],
  ["*/activity", { GET: ([o]) => ({ kind: "list-activity", rawOrgId: at(o) }) }],
  ["*/threads", { GET: ([o]) => ({ kind: "list-threads", rawOrgId: at(o) }), POST: ([o]) => ({ kind: "create-thread", rawOrgId: at(o) }) }],
  ["*/threads/*", {
    GET: ([o, t]) => ({ kind: "get-thread", rawOrgId: at(o), rawThreadId: at(t) }),
    DELETE: ([o, t]) => ({ kind: "delete-thread", rawOrgId: at(o), rawThreadId: at(t) })
  }],
  ["*/threads/*/messages", { POST: ([o, t]) => ({ kind: "post-thread-messages", rawOrgId: at(o), rawThreadId: at(t) }) }],
  ["*/threads/*/participants", { POST: ([o, t]) => ({ kind: "add-thread-participants", rawOrgId: at(o), rawThreadId: at(t) }) }],
  ["*/threads/*/participants/*", { DELETE: ([o, t, u]) => ({ kind: "remove-thread-participant", rawOrgId: at(o), rawThreadId: at(t), rawUserId: at(u) }) }],
  ["*/threads/*/read", { POST: ([o, t]) => ({ kind: "mark-thread-read", rawOrgId: at(o), rawThreadId: at(t) }) }],
  ["*/events", { GET: ([o]) => ({ kind: "events", rawOrgId: at(o) }) }]
];

const PLUS_ROUTES: Readonly<Record<string, readonly [method: string, route: OrgRoute]>> = {
  [PLUS_API_PREFIX]: ["GET", { kind: "get-plus" }],
  [`${PLUS_API_PREFIX}/checkout`]: ["POST", { kind: "open-plus-checkout" }],
  [`${PLUS_API_PREFIX}/portal`]: ["POST", { kind: "open-plus-portal" }]
};

const ORGS_PREFIX = "/v1/orgs";

export function matchRoute(method: string, pathname: string): RouteMatch {
  if (pathname === ORG_SERVER_DISCOVERY_PATH) {
    return method === "GET" ? { kind: "matched", route: { kind: "discovery" } } : { kind: "method-not-allowed", allow: ["GET"] };
  }
  if (pathname === WEB_ADMIN_PATH || pathname.startsWith(`${WEB_ADMIN_PATH}/`)) {
    return method === "GET" ? { kind: "matched", route: { kind: "web-admin", pathname } } : { kind: "method-not-allowed", allow: ["GET"] };
  }
  if (pathname.startsWith(`${ORG_SERVER_JOIN_PATH}/`)) {
    const [rawOrgId, rawCode, ...rest] = pathname.slice(ORG_SERVER_JOIN_PATH.length + 1).split("/");
    if (rawOrgId === undefined || rawCode === undefined || rest.length > 0) return { kind: "not-found" };
    return method === "GET" ? { kind: "matched", route: { kind: "join-page", rawOrgId, rawCode } } : { kind: "method-not-allowed", allow: ["GET"] };
  }
  if (pathname.startsWith(`${ORG_SERVER_APPROVE_PATH}/`)) {
    const [rawOrgId, rawApprovalId, ...rest] = pathname.slice(ORG_SERVER_APPROVE_PATH.length + 1).split("/");
    if (rawOrgId === undefined || rawApprovalId === undefined || rest.length > 0) return { kind: "not-found" };
    return method === "GET" ? { kind: "matched", route: { kind: "approve-page", rawOrgId, rawApprovalId } } : { kind: "method-not-allowed", allow: ["GET"] };
  }
  if (pathname.startsWith(`${ORG_SERVER_THREAD_PATH}/`)) {
    const [rawOrgId, rawThreadId, ...rest] = pathname.slice(ORG_SERVER_THREAD_PATH.length + 1).split("/");
    if (rawOrgId === undefined || rawThreadId === undefined || rest.length > 0) return { kind: "not-found" };
    return method === "GET" ? { kind: "matched", route: { kind: "thread-page", rawOrgId, rawThreadId } } : { kind: "method-not-allowed", allow: ["GET"] };
  }
  const plus = PLUS_ROUTES[pathname];
  if (plus !== undefined) return method === plus[0] ? { kind: "matched", route: plus[1] } : { kind: "method-not-allowed", allow: [plus[0]] };
  if (pathname !== ORGS_PREFIX && !pathname.startsWith(`${ORGS_PREFIX}/`)) return { kind: "not-found" };
  const segments = pathname === ORGS_PREFIX ? [] : pathname.slice(ORGS_PREFIX.length + 1).split("/");
  if (segments.some((segment) => segment.length === 0)) return { kind: "not-found" };

  for (const [pattern, table] of PATTERNS) {
    const params = matchPattern(pattern, segments);
    if (params === null) continue;
    const build = table[method];
    return build === undefined ? { kind: "method-not-allowed", allow: Object.keys(table) } : { kind: "matched", route: build(params) };
  }
  return { kind: "not-found" };
}

function matchPattern(pattern: string, segments: readonly string[]): string[] | null {
  const parts = pattern === "" ? [] : pattern.split("/");
  if (parts.length !== segments.length) return null;
  const params: string[] = [];
  for (const [index, part] of parts.entries()) {
    const segment = segments[index];
    if (segment === undefined) return null;
    if (part === "*") params.push(segment);
    else if (part !== segment) return null;
  }
  return params;
}

/** Patterns guarantee each `*` produced a parameter; this keeps the table free of non-null assertions. */
function at(value: string | undefined): string {
  return value ?? "";
}
