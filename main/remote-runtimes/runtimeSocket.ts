import { WebSocket } from "ws";
import type { RuntimeSessionOptions } from "@main/types/remote-runtimes/service.types";

const HANDSHAKE_TIMEOUT_MS = 20_000;
const ABNORMAL_CLOSE = 1006;

/** Node WebSocket for a computer's event stream. It must send an Origin, and like native phones it uses that computer's own. */
export const openRuntimeSocket: RuntimeSessionOptions["openSocket"] = (url, hostname, handlers) => {
  let closed = false;
  const finish = (code: number, reason = ""): void => { if (!closed) { closed = true; handlers.onClose(code, reason); } };
  const socket = new WebSocket(url, { origin: `https://${hostname}`, handshakeTimeout: HANDSHAKE_TIMEOUT_MS, followRedirects: false });
  socket.on("open", () => handlers.onOpen());
  socket.on("message", (data, isBinary) => { if (!isBinary) handlers.onMessage(data.toString()); });
  socket.on("close", (code, reason) => finish(code, reason.toString()));
  // A socket that never opened may not report a close, so an error always ends it.
  socket.on("error", () => { handlers.onError(); finish(ABNORMAL_CLOSE); });
  return {
    send(data) { if (socket.readyState === WebSocket.OPEN) socket.send(data); },
    close(code, reason) { if (socket.readyState === WebSocket.CONNECTING) socket.terminate(); else socket.close(code, reason); }
  };
};
