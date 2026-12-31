import { runtimeBodyLimit } from "@shared/remote-access/attachments";
import { createServer } from "node:http";
import type { IncomingMessage } from "node:http";
import type { Socket } from "node:net";
import { WebSocketServer, WebSocket } from "ws";
import { RUNTIME_ROUTES } from "@shared/remote-access/runtimeApi";
import { NORA_RELAY_NAME, REALTIME_CLOSE_CODES, REMOTE_LIMITS } from "@shared/remote-access/constants";
import type { RuntimeServer, RuntimeServerOptions, SocketPeer } from "@main/types/remote-access/http/runtime.types";
import { createRuntimeApi } from "./handler";
import { attachRuntimeRealtime } from "./realtime";
import { attachTerminalStream } from "./terminalStream";
import { RuntimeFailure, describeRuntimeFailure } from "./failure";

async function incomingBody(request: IncomingMessage, maxBytes: number): Promise<ArrayBuffer> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const input of request.iterator({ destroyOnReturn: false })) {
    // Node streams are untyped at this boundary; accept only their documented byte/string chunks.
    const chunk: unknown = input;
    if (!Buffer.isBuffer(chunk) && typeof chunk !== "string") throw new RuntimeFailure("invalid", "Invalid request body.");
    const buffer = typeof chunk === "string" ? Buffer.from(chunk) : chunk;
    size += buffer.byteLength;
    if (size > maxBytes) throw new RuntimeFailure("too-large", "This request is too large.");
    chunks.push(buffer);
  }
  return Uint8Array.from(Buffer.concat(chunks)).buffer;
}

/** Only loopback is bound. Host and Origin checks also protect the listener from DNS rebinding. */
export async function startRuntimeServer(options: RuntimeServerOptions): Promise<RuntimeServer> {
  const api = createRuntimeApi(options);
  const sockets = new Set<Socket>();
  let closing = false;
  let port = options.port ?? 0;
  const allowedHost = (host: string | undefined): boolean => host === `127.0.0.1:${port}` || (!!options.hostname() && host === options.hostname());
  /**
   * Browsers send the web app's origin. Native WebSocket clients (React Native's iOS SocketRocket) derive Origin from
   * the URL they connect to, i.e. this runtime's own public hostname; that same-origin value is not forgeable by a
   * cross-site page, so it is accepted alongside the configured origins.
   */
  const allowedSocketOrigin = (origin: string | undefined): boolean => {
    if (!origin) return false;
    const hostname = options.hostname();
    return options.origins.includes(origin) || (!!hostname && origin === `https://${hostname}`);
  };
  const server = createServer({ maxHeaderSize: 16_384, requestTimeout: 120_000, headersTimeout: 10_000 }, (incoming, outgoing) => {
    void (async () => {
      try {
        if (closing || !allowedHost(incoming.headers.host)) throw new RuntimeFailure("forbidden", "This host is not allowed.");
        const method = incoming.method ?? "GET";
        const body = method === "GET" || method === "OPTIONS" ? undefined : await incomingBody(incoming, runtimeBodyLimit(method, new URL(incoming.url ?? "/", "http://runtime").pathname));
        const headers = new Headers();
        for (const [key, value] of Object.entries(incoming.headers)) {
          if (Array.isArray(value)) for (const item of value) headers.append(key, item);
          else if (value !== undefined) headers.set(key, value);
        }
        const abort = new AbortController();
        outgoing.on("close", () => { if (!outgoing.writableEnded) abort.abort(); });
        const request = new Request(new URL(incoming.url ?? "/", `http://127.0.0.1:${port}`), { method, headers,
          ...(body ? { body } : {}), signal: abort.signal });
        const response = await api.handle(request);
        if (closing || outgoing.destroyed) return;
        const responseHeaders: Record<string, string> = {};
        response.headers.forEach((value, name) => { responseHeaders[name] = value; });
        outgoing.writeHead(response.status, responseHeaders);
        outgoing.end(Buffer.from(await response.arrayBuffer()));
      } catch (error) {
        if (outgoing.destroyed) return;
        const failure = describeRuntimeFailure(error);
        outgoing.writeHead(failure.status, { "Content-Type": "application/json", "Cache-Control": "no-store", Connection: "close" });
        outgoing.end(JSON.stringify({ error: { code: failure.code, message: failure.message } }));
      }
    })();
  });
  server.maxConnections = 128;
  server.maxRequestsPerSocket = 100;
  server.on("connection", (socket) => { sockets.add(socket); socket.once("close", () => sockets.delete(socket)); });
  const createSockets = () => new WebSocketServer({ noServer: true, maxPayload: 8192, perMessageDeflate: false });
  const events = { sockets: createSockets(), limit: REMOTE_LIMITS.maxRealtimeSockets };
  const terminals = { sockets: createSockets(), limit: REMOTE_LIMITS.maxTerminalSockets };
  const socketPeer = <Message>(client: WebSocket): SocketPeer<Message> => ({
    send(message) {
      if (client.readyState !== WebSocket.OPEN || client.bufferedAmount > 1024 * 1024) return false;
      client.send(JSON.stringify(message)); return true;
    },
    busy: () => client.bufferedAmount > 64 * 1024,
    close(code) { client.close(code); const force = setTimeout(() => client.terminate(), 1000); force.unref(); },
    onMessage(listener) { client.on("message", (data, binary) => { if (binary) client.close(REALTIME_CLOSE_CODES.forbidden); else listener(data.toString()); }); },
    onClose(listener) { client.once("close", listener); }
  });
  server.on("upgrade", (request, socket, head) => {
    try {
      const url = new URL(request.url ?? "/", `http://127.0.0.1:${port}`);
      const stream = url.pathname === RUNTIME_ROUTES.realtime ? events : url.pathname === RUNTIME_ROUTES.terminalStream && options.terminals ? terminals : null;
      if (closing || !stream || !allowedHost(request.headers.host) || !allowedSocketOrigin(request.headers.origin)
        || [...url.searchParams.keys()].some((key) => key !== "ticket")) throw new Error("Rejected handshake");
      const ticket = url.searchParams.get("ticket") ?? "";
      if (ticket.length > 128 || stream.sockets.clients.size >= stream.limit) throw new Error("Rejected handshake");
      const identity = api.tickets.consume(ticket);
      if (!identity || !options.permits(identity)) throw new Error("Rejected handshake");
      stream.sockets.handleUpgrade(request, socket, head, (client) => {
        client.on("error", () => client.terminate());
        client.once("close", options.presence.connect(identity, () => client.close(REALTIME_CLOSE_CODES.forbidden)));
        if (stream === events) attachRuntimeRealtime(options, api.tickets, socketPeer(client), identity);
        else attachTerminalStream(options, api.tickets, socketPeer(client), identity);
      });
    } catch { socket.end("HTTP/1.1 403 Forbidden\r\nConnection: close\r\nContent-Length: 0\r\n\r\n"); }
  });
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, "127.0.0.1", () => { server.removeListener("error", reject); resolve(); });
  }).catch((error: unknown) => { closeSockets(); throw error; });
  const address = server.address();
  if (!address || typeof address === "string") throw new Error(`${NORA_RELAY_NAME} could not open its loopback listener.`);
  port = address.port;
  server.on("error", () => { void close(); });
  function closeSockets(): void {
    for (const { sockets: open } of [events, terminals]) {
      for (const client of open.clients) { client.close(REALTIME_CLOSE_CODES.unavailable); client.terminate(); }
      open.close();
    }
  }
  async function close(): Promise<void> {
    if (closing) return;
    closing = true; api.tickets.clear();
    closeSockets();
    const done = new Promise<void>((resolve) => server.close(() => resolve()));
    for (const socket of sockets) socket.destroy();
    await done;
  }
  return { port, close };
}
