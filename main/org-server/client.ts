import { orgActionHttp, parseOrgActionResult } from "@shared/org-server/actions";
import { ORG_SERVER_DISCOVERY_PATH, ORG_SERVER_PROTOCOL_VERSION } from "@shared/org-server/constants";
import { orgServerErrorSchema } from "@shared/org-server/errors";
import { orgDiscoverySchema } from "@shared/org-server/organizations";
import type { OrgServerClient, OrgServerClientOptions } from "@main/types/org-server/orgServer.types";
import { OrgServerError } from "./errors";

const REQUEST_TIMEOUT_MS = 20_000;

/** Reads a JSON body; a non-JSON answer (a proxy error page, say) means this is not a reachable org server. */
async function readJson(response: Response, origin: string): Promise<unknown> {
  try { return await response.json(); }
  catch { throw new OrgServerError(null, `${new URL(origin).host} did not answer like a Nora server.`); }
}

/**
 * Calls one org server. Requests carry a server token for that origin, never the Clerk session; a refused token is
 * dropped and the request retried once with a fresh one. Responses are validated against the shared contracts.
 */
export function createOrgServerClient(options: OrgServerClientOptions): OrgServerClient {
  const { origin } = options;
  const host = new URL(origin).host;

  const send = async (path: string, init: RequestInit, signal: AbortSignal): Promise<Response> => {
    try { return await options.fetch(new URL(path, origin), { ...init, signal, redirect: "error" }); }
    catch (error) {
      signal.throwIfAborted();
      throw new OrgServerError(null, `Could not reach ${host}.`, { cause: error });
    }
  };

  return {
    origin,
    async discover(signal) {
      const timeout = AbortSignal.any([signal, AbortSignal.timeout(REQUEST_TIMEOUT_MS)]);
      const response = await send(ORG_SERVER_DISCOVERY_PATH, { method: "GET" }, timeout);
      const discovery = orgDiscoverySchema.safeParse(await readJson(response, origin));
      if (!response.ok || !discovery.success) throw new OrgServerError(null, `${host} is not a Nora organisation server.`);
      if (discovery.data.protocolVersion > ORG_SERVER_PROTOCOL_VERSION) {
        throw new OrgServerError(null, `${host} needs a newer version of Nora.`);
      }
      return discovery.data;
    },
    async run(action, signal) {
      const timeout = AbortSignal.any([signal, AbortSignal.timeout(REQUEST_TIMEOUT_MS)]);
      const request = orgActionHttp(action);
      const attempt = async (retry: boolean): Promise<unknown> => {
        const token = await options.tokens.token(origin, timeout);
        const response = await send(request.path, {
          method: request.method,
          headers: { Authorization: `Bearer ${token}`, ...(request.body ? { "Content-Type": "application/json" } : {}) },
          ...(request.body ? { body: JSON.stringify(request.body) } : {})
        }, timeout);
        if (response.status === 401 && retry) {
          options.tokens.invalidate(origin, token);
          return attempt(false);
        }
        const input = await readJson(response, origin);
        if (response.ok) return input;
        const failure = orgServerErrorSchema.safeParse(input);
        throw failure.success ? new OrgServerError(failure.data.error.code, failure.data.error.message)
          : new OrgServerError(null, `${host} could not complete this request.`);
      };
      const result = parseOrgActionResult(action.kind, await attempt(true));
      if (result === null) throw new OrgServerError(null, `${host} sent a response this version of Nora does not understand.`);
      return result;
    }
  };
}
