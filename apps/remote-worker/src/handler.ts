import {
  deleteRuntimeResponseSchema,
  installationIdSchema,
  listRuntimesResponseSchema,
  provisionRuntimeRequestSchema,
  provisionRuntimeResponseSchema,
  renameRuntimeRequestSchema,
  rotateRuntimeResponseSchema,
  runtimeResponseSchema
} from "@shared/remote-access/directory";
import {
  deletePushDeviceResponseSchema,
  pushDeviceIdSchema,
  pushDeviceResponseSchema,
  registerPushDeviceRequestSchema,
  sendPushRequestSchema,
  sendPushResponseSchema
} from "@shared/remote-access/push";
import { redeemServerSetupRequestSchema, redeemServerSetupResponseSchema, reportServerSetupRequestSchema, reportServerSetupResponseSchema,
  serverSetupIdSchema, serverSetupResponseSchema, startServerSetupRequestSchema, startServerSetupResponseSchema } from "@shared/remote-access/serverSetup";
import { accountPlanSchema } from "@shared/remote-access/plan";
import { SERVER_TOKEN_LIMITS, SERVER_TOKEN_ROUTE } from "@shared/org-server/constants";
import { issueServerTokenRequestSchema, issueServerTokenResponseSchema, serverTokenJwksSchema } from "@shared/org-server/serverTokens";
import type { z } from "zod";
import { authenticate } from "./auth";
import { decideCors, preflightResponse, withCors } from "./cors";
import { DirectoryFailure } from "./errors/directoryFailure";
import { UpstreamError } from "./errors/upstreamError";
import { contractResponse, errorResponse, jsonResponse } from "./http/responses";
import { matchRoute } from "./router";
import type { VerifiedSessionClaims } from "./types/auth.types";
import type { DirectoryHandlerDeps } from "./types/handler.types";
import type { RateLimitScope } from "./types/rateLimit.types";
import type { ServerSetupService } from "./types/serverSetup.types";
import type { SessionRoute, SetupCodeRoute } from "./types/router.types";

/** Request bodies here are tiny; anything larger is refused before parsing. */
const MAX_BODY_BYTES = 4 * 1024;
/** A push batch carries up to 10 notifications with titles, bodies and IDs at their contract limits. */
const MAX_PUSH_SEND_BODY_BYTES = 16 * 1024;
/** Clerk sends whole user records for some events. */
const MAX_WEBHOOK_BODY_BYTES = 256 * 1024;

export function createDirectoryHandler(deps: DirectoryHandlerDeps): (request: Request) => Promise<Response> {
  return async (request) => {
    const cors = decideCors(request.headers.get("Origin"), originsFor(new URL(request.url).pathname, deps));
    if (request.method === "OPTIONS") return preflightResponse(cors);
    // A browser on an unlisted origin is refused outright so it cannot trigger side effects it could not read.
    if (cors.kind === "denied") return errorResponse("forbidden", "Origin not allowed.");
    return withCors(await handleRequest(request, deps), cors);
  };
}

/** Server sign-in and everything else accept different pages, so neither kind of page can use the other's routes. */
function originsFor(pathname: string, deps: DirectoryHandlerDeps): readonly string[] {
  return pathname === SERVER_TOKEN_ROUTE ? deps.serverSignInOrigins : deps.allowedOrigins;
}

async function handleRequest(request: Request, deps: DirectoryHandlerDeps): Promise<Response> {
  const match = matchRoute(request.method, new URL(request.url).pathname);
  if (match.kind === "not-found") return errorResponse("not-found", "Not found.");
  if (match.kind === "method-not-allowed") {
    return errorResponse("invalid", "Method not allowed.", { status: 405, headers: { Allow: match.allow.join(", ") } });
  }

  if (match.route.kind === "jwks") return jwksResponse(deps);
  if (match.route.kind === "clerk-webhook") return answering(() => clerkWebhook(request, deps));

  if (match.route.kind === "server-setup-redeem" || match.route.kind === "server-setup-report") return setupCodeRequest(match.route, request, deps);

  // Pushes are started only by the desktop runtime, never by a browser, even one on an allowed origin.
  if (match.route.kind === "push-send" && request.headers.get("Origin") !== null) {
    return errorResponse("forbidden", "Notifications can only be sent from a Nora computer.");
  }

  const session = await authenticate(request, deps.verifier);
  if (session === null) return errorResponse("unauthenticated", "Authentication required.");
  const { userId } = session;
  // A session created on an org web admin page keeps that page's limits even when sent without an `Origin` header.
  if (match.route.kind !== "server-token" && signInPage(session, deps) !== null) {
    return errorResponse("forbidden", "This sign-in can only be used with an organisation server.");
  }

  for (const scope of rateLimitScopes(match.route)) {
    if (!(await deps.rateLimiter.allow(scope, userId))) return errorResponse("rate-limited", "Too many requests. Try again shortly.");
  }

  const { route } = match;
  return answering(() => dispatch(route, request, session, deps));
}

async function answering(work: () => Promise<Response>): Promise<Response> {
  try {
    return await work();
  } catch (error) {
    if (error instanceof DirectoryFailure) return errorResponse(error.code, error.message);
    if (error instanceof UpstreamError) return errorResponse("upstream", "A dependency failed. Try again shortly.");
    return errorResponse("internal", "Unexpected server error.");
  }
}

/** From a server being set up. The code is the only credential, so guesses are limited by where they come from. */
async function setupCodeRequest(route: SetupCodeRoute, request: Request, deps: DirectoryHandlerDeps): Promise<Response> {
  if (request.headers.get("Origin") !== null) return errorResponse("forbidden", "Setup codes can only be used by a Nora server.");
  if (!(await deps.rateLimiter.allow("server-setup", request.headers.get("CF-Connecting-IP") ?? "unknown"))) {
    return errorResponse("rate-limited", "Too many requests. Try again shortly.");
  }
  return answering(async () => {
    const setups = requireSetups(deps);
    if (route.kind === "server-setup-redeem") {
      return contractResponse(redeemServerSetupResponseSchema, { link: await setups.redeem(await readJsonBody(request, redeemServerSetupRequestSchema)) });
    }
    await setups.report(await readJsonBody(request, reportServerSetupRequestSchema));
    return contractResponse(reportServerSetupResponseSchema, { received: true });
  });
}

function requireSetups({ serverSetups }: DirectoryHandlerDeps): ServerSetupService {
  if (serverSetups === null) throw new DirectoryFailure("not-found", "Servers cannot be set up from a phone here.");
  return serverSetups;
}

/** Any answer but success makes Clerk send the event again later. */
async function clerkWebhook(request: Request, deps: DirectoryHandlerDeps): Promise<Response> {
  const body = await readTextBounded(request, MAX_WEBHOOK_BODY_BYTES);
  switch (await deps.accountEvents.receive(request.headers, body)) {
    case "accepted": return new Response(null, { status: 204 });
    case "unverified": return errorResponse("unauthenticated", "Invalid signature.");
    case "not-configured": return errorResponse("internal", "Service misconfigured.");
  }
}

/** The org web admin origin a session was created on, or null for the desktop, phones and the web app. */
function signInPage(session: VerifiedSessionClaims, deps: DirectoryHandlerDeps): string | null {
  const party = session.authorizedParty;
  return party !== null && deps.serverSignInOrigins.includes(party) ? party : null;
}

/** A page may only sign in to the server it was loaded from, using a session created there. */
function mayPageSignIn(page: string, audience: string, session: VerifiedSessionClaims): boolean {
  return audience === page && (session.authorizedParty === null || session.authorizedParty === page);
}

/** Public and cacheable: verifying servers fetch it without credentials. */
function jwksResponse(deps: DirectoryHandlerDeps): Response {
  const jwks = deps.serverTokens.jwks();
  if (jwks === null) return errorResponse("not-found", "Not found.");
  const parsed = serverTokenJwksSchema.safeParse(jwks);
  if (!parsed.success) return errorResponse("internal", "Unexpected server error.");
  return jsonResponse(parsed.data, 200, { "Cache-Control": "public, max-age=300" });
}

async function dispatch(route: SessionRoute, request: Request, session: VerifiedSessionClaims,
  deps: DirectoryHandlerDeps): Promise<Response> {
  const { userId } = session;
  const { service } = deps;
  switch (route.kind) {
    case "list":
      return contractResponse(listRuntimesResponseSchema, { runtimes: [...(await service.list(userId))] });
    case "provision": {
      const body = await readJsonBody(request, provisionRuntimeRequestSchema);
      return contractResponse(provisionRuntimeResponseSchema, await service.provision(userId, body));
    }
    case "rename": {
      const installationId = parseInstallationId(route.rawInstallationId);
      const body = await readJsonBody(request, renameRuntimeRequestSchema);
      return contractResponse(runtimeResponseSchema, { runtime: await service.rename(userId, installationId, body.name) });
    }
    case "delete": {
      const installationId = parseInstallationId(route.rawInstallationId);
      await service.remove(userId, installationId);
      return contractResponse(deleteRuntimeResponseSchema, { deleted: true, installationId });
    }
    case "rotate": {
      const installationId = parseInstallationId(route.rawInstallationId);
      return contractResponse(rotateRuntimeResponseSchema, await service.rotate(userId, installationId));
    }
    case "plan":
      return contractResponse(accountPlanSchema, await deps.plans.read(userId));
    case "start-server-bots-trial":
      return contractResponse(accountPlanSchema, await deps.plans.startServerBotsTrial(userId));
    case "push-register": {
      const body = await readJsonBody(request, registerPushDeviceRequestSchema);
      return contractResponse(pushDeviceResponseSchema, { device: await deps.push.register(userId, body) });
    }
    case "push-unregister": {
      const deviceId = parsePathId(route.rawDeviceId, pushDeviceIdSchema, "Invalid device ID.");
      await deps.push.remove(userId, deviceId);
      return contractResponse(deletePushDeviceResponseSchema, { deleted: true, deviceId });
    }
    case "push-send": {
      const body = await readJsonBody(request, sendPushRequestSchema, MAX_PUSH_SEND_BODY_BYTES);
      return contractResponse(sendPushResponseSchema, await deps.push.send(userId, body));
    }
    case "server-setup-start": {
      const { role } = await readJsonBody(request, startServerSetupRequestSchema);
      return contractResponse(startServerSetupResponseSchema, await requireSetups(deps).start(userId, role));
    }
    case "server-setup-read":
      return contractResponse(serverSetupResponseSchema, { setup: await requireSetups(deps).read(userId, parseSetupId(route.rawSetupId)) });
    case "server-setup-cancel":
      return contractResponse(serverSetupResponseSchema, { setup: await requireSetups(deps).cancel(userId, parseSetupId(route.rawSetupId)) });
    case "server-token": {
      const body = await readJsonBody(request, issueServerTokenRequestSchema);
      const page = request.headers.get("Origin") ?? signInPage(session, deps);
      if (page !== null && !mayPageSignIn(page, body.audience, session)) {
        return errorResponse("forbidden", "A web page can only sign in to its own server.");
      }
      const lifetime = page === null ? SERVER_TOKEN_LIMITS.lifetimeSeconds : SERVER_TOKEN_LIMITS.browserLifetimeSeconds;
      return contractResponse(issueServerTokenResponseSchema, await deps.serverTokens.issue(userId, body.audience, lifetime));
    }
  }
}

function rateLimitScopes(route: SessionRoute): readonly RateLimitScope[] {
  switch (route.kind) {
    case "provision":
    case "rotate":
    case "server-setup-start":
      return ["general", "provisioning"];
    case "push-register":
    case "push-unregister":
    case "push-send":
      return ["general", "push"];
    case "list":
    case "rename":
    case "delete":
    case "plan":
    case "start-server-bots-trial":
    case "server-token":
    case "server-setup-read":
    case "server-setup-cancel":
      return ["general"];
  }
}

function parseInstallationId(raw: string): string {
  return parsePathId(raw, installationIdSchema, "Invalid installation ID.");
}

function parseSetupId(raw: string): string {
  return parsePathId(raw, serverSetupIdSchema, "Invalid setup ID.");
}

function parsePathId(raw: string, schema: z.ZodType<string>, message: string): string {
  let decoded: string;
  try {
    decoded = decodeURIComponent(raw);
  } catch {
    throw new DirectoryFailure("invalid", message);
  }
  const parsed = schema.safeParse(decoded);
  if (!parsed.success) throw new DirectoryFailure("invalid", message);
  return parsed.data;
}

async function readTextBounded(request: Request, maxBytes: number): Promise<string> {
  const lengthHeader = request.headers.get("Content-Length");
  if (lengthHeader !== null) {
    const declared = Number(lengthHeader);
    if (Number.isFinite(declared) && declared > maxBytes) throw new DirectoryFailure("invalid", "Request body too large.");
  }
  if (request.body === null) return "";
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel();
        throw new DirectoryFailure("invalid", "Request body too large.");
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const combined = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    combined.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder().decode(combined);
}

async function readJsonBody<T>(request: Request, schema: z.ZodType<T>, maxBytes = MAX_BODY_BYTES): Promise<T> {
  const text = await readTextBounded(request, maxBytes);
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    throw new DirectoryFailure("invalid", "Request body must be JSON.");
  }
  const parsed = schema.safeParse(json);
  if (!parsed.success) throw new DirectoryFailure("invalid", "Request body failed validation.");
  return parsed.data;
}
