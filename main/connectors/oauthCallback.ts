import { createServer } from "node:http";
import type { IncomingMessage, Server, ServerResponse } from "node:http";
import type {
  ConnectorSignInStopReason,
  OAuthCallbackHost,
  OAuthCallbackHostOptions,
  OAuthCallbackServer
} from "@main/types/connectors/connectors.types";
import { signInStopReason } from "./signInStopped";

const CALLBACK_PATH = "/callback";
const PAGE_STYLE = "font-family:system-ui,sans-serif;max-width:28rem;margin:20vh auto;padding:0 1rem;text-align:center;color:#333";
/** Long enough for a browser tab left on a consent screen after Nora gave up to still get an explanation. */
export const CALLBACK_LINGER_MS = 10 * 60_000;

/** What a browser returning for a sign-in Nora already stopped is told. */
const STOPPED_PAGES: Record<ConnectorSignInStopReason, { title: string; detail: string }> = {
  "timed-out": { title: "Sign-in timed out", detail: "Nora stopped waiting for this sign-in. Return to Nora and start the sign-in again." },
  replaced: { title: "This sign-in was replaced", detail: "A newer sign-in was started in Nora. Finish it in the newest browser tab, or start again from Nora." },
  cancelled: { title: "Sign-in was cancelled", detail: "This sign-in was stopped in Nora. Start it again from Nora if you still want to connect." }
};

/** Settles the sign-in a browser returned for, and says what to tell the browser. */
type Waiter = (params: URLSearchParams) => { status: number; title: string; detail: string };

function page(response: ServerResponse, status: number, title: string, detail: string): void {
  const escape = (text: string) => text.replace(/[&<>"']/g, (character) => `&#${character.charCodeAt(0)};`);
  response.writeHead(status, { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" });
  response.end(`<!doctype html><meta charset="utf-8"><title>${escape(title)}</title><body style="${PAGE_STYLE}"><h1 style="font-size:1.25rem">${escape(title)}</h1><p>${escape(detail)}</p></body>`);
}

function listen(server: Server, port: number): Promise<number> {
  return new Promise((resolve, reject) => {
    const onError = (error: Error) => { server.off("listening", onListening); reject(error); };
    const onListening = () => {
      server.off("error", onError);
      const address = server.address();
      if (!address || typeof address === "string") reject(new Error("The sign-in callback did not get a port"));
      else resolve(address.port);
    };
    server.once("error", onError);
    server.once("listening", onListening);
    server.listen(port, "127.0.0.1");
  });
}

const closeServer = (server: Server): Promise<void> => new Promise((resolve) => { server.closeAllConnections(); server.close(() => resolve()); });

/**
 * The loopback redirect target for connector sign-ins (RFC 8252). One listener serves every sign-in by its `state`, so a retry
 * reuses the port the previous attempt used instead of racing its shutdown onto another one. It listens while any sign-in is
 * waiting, and for `lingerMs` after one stops without a code, so a browser that returns late gets a page saying why (timed out,
 * replaced or cancelled) rather than a refused connection. A code is only ever delivered to the sign-in whose state it carries.
 */
export function createOAuthCallbackHost({ preferredPort, lingerMs = CALLBACK_LINGER_MS }: OAuthCallbackHostOptions): OAuthCallbackHost {
  const waiters = new Map<string, Waiter>();
  const stopped = new Map<string, { reason: ConnectorSignInStopReason; until: number }>();
  let listening: Promise<{ server: Server; port: number }> | null = null;
  let leases = 0;
  let closeTimer: ReturnType<typeof setTimeout> | null = null;

  function onRequest(request: IncomingMessage, response: ServerResponse): void {
    const url = new URL(request.url ?? "/", "http://127.0.0.1");
    if (url.pathname !== CALLBACK_PATH) { page(response, 404, "Not found", "This address only completes Nora sign-ins."); return; }
    const state = url.searchParams.get("state") ?? "";
    const waiter = waiters.get(state);
    if (waiter) { const { status, title, detail } = waiter(url.searchParams); page(response, status, title, detail); return; }
    const ended = stopped.get(state);
    if (ended && ended.until > Date.now()) { page(response, 410, STOPPED_PAGES[ended.reason].title, STOPPED_PAGES[ended.reason].detail); return; }
    page(response, 400, "Sign-in not recognised", "This sign-in was not started from Nora, or it has already finished. Start it again from Nora.");
  }

  const start = (): Promise<{ server: Server; port: number }> => listening ??= (async () => {
    const server = createServer(onRequest);
    try { return { server, port: await listen(server, preferredPort) }; }
    catch { return { server, port: await listen(server, 0) }; }
  })().catch((error: unknown) => { listening = null; throw error; });

  function stopListening(): Promise<void> {
    if (closeTimer) { clearTimeout(closeTimer); closeTimer = null; }
    const current = listening;
    listening = null;
    return current ? current.then(({ server }) => closeServer(server), () => undefined) : Promise.resolve();
  }

  /** Closes once no sign-in holds the listener and no stopped one's browser tab can still return. */
  function settle(): Promise<void> {
    if (closeTimer) { clearTimeout(closeTimer); closeTimer = null; }
    if (leases > 0) return Promise.resolve();
    const now = Date.now();
    for (const [state, entry] of stopped) if (entry.until <= now) stopped.delete(state);
    if (!stopped.size) return stopListening();
    const next = Math.min(...[...stopped.values()].map((entry) => entry.until));
    closeTimer = setTimeout(() => { void settle(); }, Math.max(next - now, 0));
    closeTimer.unref?.();
    return Promise.resolve();
  }

  function waitForCode(state: string, signal: AbortSignal): Promise<string> {
    return new Promise<string>((resolve, reject) => {
      const finish = () => { waiters.delete(state); signal.removeEventListener("abort", onAbort); };
      const onAbort = () => {
        finish();
        stopped.set(state, { reason: signInStopReason(signal.reason), until: Date.now() + lingerMs });
        reject(signal.reason instanceof Error ? signal.reason : new Error("The sign-in was cancelled."));
      };
      if (signal.aborted) { onAbort(); return; }
      signal.addEventListener("abort", onAbort, { once: true });
      waiters.set(state, (params) => {
        finish();
        const error = params.get("error");
        const code = params.get("code");
        if (error || !code) {
          const detail = params.get("error_description") ?? error ?? "The server did not return an authorization code.";
          reject(new Error(detail));
          return { status: 400, title: "Sign-in did not complete", detail: `${detail} You can close this tab and try again from Nora.` };
        }
        resolve(code);
        return { status: 200, title: "Signed in", detail: "You can close this tab and return to Nora." };
      });
    });
  }

  return {
    async open(): Promise<OAuthCallbackServer> {
      leases += 1;
      if (closeTimer) { clearTimeout(closeTimer); closeTimer = null; }
      let port: number;
      try { ({ port } = await start()); }
      catch (error) { leases -= 1; await settle(); throw error; }
      let released = false;
      return {
        redirectUrl: `http://127.0.0.1:${port}${CALLBACK_PATH}`,
        waitForCode,
        close: () => {
          if (released) return Promise.resolve();
          released = true;
          leases -= 1;
          return settle();
        }
      };
    },
    deliver(callbackUrl) {
      if (!URL.canParse(callbackUrl)) return false;
      const url = new URL(callbackUrl);
      const waiter = url.hostname === "127.0.0.1" && url.pathname === CALLBACK_PATH ? waiters.get(url.searchParams.get("state") ?? "") : undefined;
      waiter?.(url.searchParams);
      return waiter !== undefined;
    },
    close() {
      leases = 0;
      waiters.clear();
      stopped.clear();
      return stopListening();
    }
  };
}
