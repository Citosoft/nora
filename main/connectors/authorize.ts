import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { auth, UnauthorizedError } from "@modelcontextprotocol/sdk/client/auth.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import type { ConnectorAuthorizationHints } from "@main/types/connectors/connectors.types";
import type { ConnectorOAuthClient } from "./oauthClient";

/** Starts sign-in from the server's OAuth metadata, for servers that never challenge a connection (`unchallengedSignIn`). */
async function authorizeUnchallenged(url: string, provider: ConnectorOAuthClient, code: Promise<string>, scope: string | undefined,
  fetchFn: typeof fetch): Promise<void> {
  const options = { serverUrl: url, ...(scope ? { scope } : {}), fetchFn };
  if (await auth(provider, options) === "REDIRECT") await auth(provider, { ...options, authorizationCode: await code });
}

/**
 * Let the MCP transport read the server's challenge, including its metadata URL and required scopes, before OAuth. `scope`
 * narrows what is asked for when the server would otherwise request everything it supports.
 */
export async function authorizeConnector(url: string, provider: ConnectorOAuthClient, code: Promise<string>, signal: AbortSignal,
  fetchFn: typeof fetch = fetch, hints: ConnectorAuthorizationHints = {}): Promise<void> {
  const client = new Client({ name: "nora", version: "1.0.0" });
  const transport = new StreamableHTTPClientTransport(new URL(url), { authProvider: provider,
    fetch: (input, init) => fetchFn(input, { ...init, signal: init?.signal ? AbortSignal.any([signal, init.signal]) : signal }) });
  try {
    try {
      await client.connect(transport, { signal });
      if (hints.unchallengedSignIn && !provider.signInRequired) await authorizeUnchallenged(url, provider, code, hints.scope, fetchFn);
    } catch (error) {
      if (!(error instanceof UnauthorizedError) || !provider.signInRequired) throw error;
      await transport.finishAuth(await code);
    }
  } finally {
    await client.close();
  }
}
