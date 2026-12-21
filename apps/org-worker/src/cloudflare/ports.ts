import { CONNECT_HEADERS } from "./connectHeaders";
import type { OrgHubPort, UserHubPort } from "../types/operations.types";
import type { RateLimiter } from "../types/handler.types";
import type { OrgWorkerBindings } from "../types/env.types";

export function cloudflareOrgHub(env: OrgWorkerBindings, orgId: string): OrgHubPort {
  const stub = env.ORG_HUB.get(env.ORG_HUB.idFromName(orgId));
  return {
    call: (actor, operation) => stub.call(actor, operation),
    memberRole: (userId) => stub.memberRole(userId),
    previewInvite: (codeHash) => stub.previewInvite(codeHash),
    connect(request, userId) {
      const headers = new Headers(request.headers);
      headers.set(CONNECT_HEADERS.userId, userId);
      headers.set(CONNECT_HEADERS.orgId, orgId);
      return stub.fetch(new Request(request.url, { method: request.method, headers }));
    }
  };
}

export function cloudflareUserHub(env: OrgWorkerBindings, userId: string): UserHubPort {
  const stub = env.USER_HUB.get(env.USER_HUB.idFromName(userId));
  return {
    list: () => stub.list(),
    count: () => stub.count(),
    apply: (updates) => stub.apply([...updates])
  };
}

/** Workers rate limiting when bound (Nora Cloud); otherwise every request is allowed. */
export function bindingRateLimiter(binding: RateLimit | undefined): RateLimiter {
  return {
    async allow(key) {
      if (binding === undefined) return true;
      return (await binding.limit({ key })).success;
    }
  };
}
