import { WebSocket } from "ws";
import type { OpenOrgEventSocket } from "@main/types/org-server/orgServer.types";
import { ORG_EVENTS_CLOSE } from "./events";

const MAX_MESSAGE_BYTES = 512 * 1024;
const HANDSHAKE_TIMEOUT_MS = 20_000;

const refusedUpgradeCode = (status: number | undefined): number =>
  status === 401 ? ORG_EVENTS_CLOSE.unauthenticated : status === 403 ? ORG_EVENTS_CLOSE.forbidden
    : status === 404 ? ORG_EVENTS_CLOSE.notFound : 1006;

/** Node WebSocket adapter for org events: `ws` can send the Authorization header the server requires. */
export const openWsOrgEventSocket: OpenOrgEventSocket = (url, token, handlers) => {
  let closed = false;
  const finish = (code: number): void => { if (!closed) { closed = true; handlers.onClose(code); } };
  const socket = new WebSocket(url, { headers: { Authorization: `Bearer ${token}` }, maxPayload: MAX_MESSAGE_BYTES,
    handshakeTimeout: HANDSHAKE_TIMEOUT_MS, followRedirects: false });
  socket.on("open", () => handlers.onOpen());
  socket.on("message", (data, isBinary) => { if (!isBinary) handlers.onMessage(data.toString()); });
  socket.on("unexpected-response", (_request, response) => { finish(refusedUpgradeCode(response.statusCode)); socket.terminate(); });
  socket.on("close", (code) => finish(code));
  socket.on("error", () => finish(1006));
  return {
    send(text) { if (socket.readyState === WebSocket.OPEN) socket.send(text); },
    close() { closed = true; socket.terminate(); }
  };
};
