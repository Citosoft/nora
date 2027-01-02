import { SERVER_TOKEN_JWKS_PATH, SERVER_TOKEN_ROUTE } from "@shared/org-server/constants";
import { PLAN_ROUTES } from "@shared/remote-access/plan";
import { PUSH_ROUTES } from "@shared/remote-access/push";
import { SERVER_SETUP_ROUTES } from "@shared/remote-access/serverSetup";
import type { RouteMatch } from "./types/router.types";

const RUNTIMES_PREFIX = "/v1/runtimes";
const CLERK_WEBHOOK_PATH = "/v1/webhooks/clerk";

/** Pure path/method matching. Path IDs are returned raw; validation happens after authentication. */
export function matchRoute(method: string, pathname: string): RouteMatch {
  if (pathname === SERVER_TOKEN_JWKS_PATH) return method === "GET" ? matched({ kind: "jwks" }) : notAllowed(["GET"]);
  if (pathname === SERVER_TOKEN_ROUTE) return method === "POST" ? matched({ kind: "server-token" }) : notAllowed(["POST"]);
  if (pathname === CLERK_WEBHOOK_PATH) return method === "POST" ? matched({ kind: "clerk-webhook" }) : notAllowed(["POST"]);
  if (pathname === PLAN_ROUTES.plan) return method === "GET" ? matched({ kind: "plan" }) : notAllowed(["GET"]);
  if (pathname === PLAN_ROUTES.serverBotsTrial) return method === "POST" ? matched({ kind: "start-server-bots-trial" }) : notAllowed(["POST"]);
  if (pathname === PUSH_ROUTES.send || pathname === PUSH_ROUTES.devices || pathname.startsWith(`${PUSH_ROUTES.devices}/`)) {
    return matchPushRoute(method, pathname);
  }
  if (pathname === SERVER_SETUP_ROUTES.start || pathname.startsWith(`${SERVER_SETUP_ROUTES.start}/`)) return matchServerSetupRoute(method, pathname);
  return matchRuntimeRoute(method, pathname);
}

function matchServerSetupRoute(method: string, pathname: string): RouteMatch {
  if (pathname === SERVER_SETUP_ROUTES.start) return method === "POST" ? matched({ kind: "server-setup-start" }) : notAllowed(["POST"]);
  if (pathname === SERVER_SETUP_ROUTES.redeem) return method === "POST" ? matched({ kind: "server-setup-redeem" }) : notAllowed(["POST"]);
  if (pathname === SERVER_SETUP_ROUTES.report) return method === "POST" ? matched({ kind: "server-setup-report" }) : notAllowed(["POST"]);
  const rawSetupId = pathname.slice(SERVER_SETUP_ROUTES.start.length + 1);
  if (rawSetupId.length === 0 || rawSetupId.includes("/")) return { kind: "not-found" };
  if (method === "GET") return matched({ kind: "server-setup-read", rawSetupId });
  return method === "DELETE" ? matched({ kind: "server-setup-cancel", rawSetupId }) : notAllowed(["GET", "DELETE"]);
}

function matchPushRoute(method: string, pathname: string): RouteMatch {
  if (pathname === PUSH_ROUTES.send) return method === "POST" ? matched({ kind: "push-send" }) : notAllowed(["POST"]);
  if (pathname === PUSH_ROUTES.devices) return method === "POST" ? matched({ kind: "push-register" }) : notAllowed(["POST"]);
  const rawDeviceId = pathname.slice(PUSH_ROUTES.devices.length + 1);
  if (rawDeviceId.length === 0 || rawDeviceId.includes("/")) return { kind: "not-found" };
  return method === "DELETE" ? matched({ kind: "push-unregister", rawDeviceId }) : notAllowed(["DELETE"]);
}

function matchRuntimeRoute(method: string, pathname: string): RouteMatch {
  if (pathname === `${RUNTIMES_PREFIX}/provision`) {
    return method === "POST" ? matched({ kind: "provision" }) : notAllowed(["POST"]);
  }
  if (pathname === RUNTIMES_PREFIX) {
    return method === "GET" ? matched({ kind: "list" }) : notAllowed(["GET"]);
  }
  if (!pathname.startsWith(`${RUNTIMES_PREFIX}/`)) return { kind: "not-found" };

  const segments = pathname.slice(RUNTIMES_PREFIX.length + 1).split("/");
  const [rawInstallationId, action, ...rest] = segments;
  if (rawInstallationId === undefined || rawInstallationId.length === 0 || rest.length > 0) return { kind: "not-found" };

  if (action === undefined) {
    if (method === "PATCH") return matched({ kind: "rename", rawInstallationId });
    if (method === "DELETE") return matched({ kind: "delete", rawInstallationId });
    return notAllowed(["PATCH", "DELETE"]);
  }
  if (action === "rotate") {
    return method === "POST" ? matched({ kind: "rotate", rawInstallationId }) : notAllowed(["POST"]);
  }
  return { kind: "not-found" };
}

function matched(route: Extract<RouteMatch, { kind: "matched" }>["route"]): RouteMatch {
  return { kind: "matched", route };
}

function notAllowed(allow: readonly string[]): RouteMatch {
  return { kind: "method-not-allowed", allow };
}
