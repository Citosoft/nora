import { chmod, rm } from "node:fs/promises";
import { connect, createServer, type Socket } from "node:net";
import { isNodeError } from "@main/nodeErrors";
import type { ControlHandlers, ControlRequest, ControlResults, ControlServer } from "@main/types/server/control.types";
import { controlReplySchema, controlRequestSchema } from "./controlContract";

const MAX_LINE = 64 * 1024;

/** One JSON line each way. The socket sits in the server's private folder, so only its own user can reach it. */
function readLine(socket: Socket): Promise<string> {
  return new Promise((resolve, reject) => {
    let text = "";
    socket.setEncoding("utf8");
    socket.on("data", (chunk) => {
      text += String(chunk);
      const end = text.indexOf("\n");
      if (end >= 0) resolve(text.slice(0, end));
      else if (text.length > MAX_LINE) { reject(new Error("The message was too long.")); socket.destroy(); }
    });
    socket.once("error", reject);
    socket.once("close", () => reject(new Error("The server closed the connection.")));
  });
}

function dispatch(handlers: ControlHandlers, request: ControlRequest): Promise<ControlResults[ControlRequest["kind"]]> {
  switch (request.kind) {
    case "status": return handlers.status(request);
    case "identity": return handlers.identity(request);
    case "offer": return handlers.offer(request);
    case "link": return handlers.link(request);
    case "unlink": return handlers.unlink(request);
    case "add-project": return handlers["add-project"](request);
  }
}

export async function sendControl<Kind extends ControlRequest["kind"]>(path: string, request: Extract<ControlRequest, { kind: Kind }>): Promise<ControlResults[Kind]> {
  const socket = connect(path);
  try {
    const line = readLine(socket);
    socket.write(`${JSON.stringify(request)}\n`);
    const reply = controlReplySchema.parse(JSON.parse(await line));
    if (!reply.ok) throw new Error(reply.message);
    // Both ends are this same build on this same machine, and the handler for this kind is typed to return this result.
    return reply.value as ControlResults[Kind];
  } catch (error) {
    if (isNodeError(error) && (error.code === "ENOENT" || error.code === "ECONNREFUSED")) throw new Error("The Nora server is not running. Start it with: nora-runtime serve");
    throw error;
  } finally { socket.destroy(); }
}

const isRunning = (path: string): Promise<boolean> => new Promise((resolve) => {
  const socket = connect(path);
  socket.once("connect", () => { socket.destroy(); resolve(true); });
  socket.once("error", () => resolve(false));
});

/** Call before opening any state: two servers on one folder would corrupt each other's. */
export async function assertNotRunning(path: string): Promise<void> {
  if (await isRunning(path)) throw new Error("A Nora server is already running with this folder.");
}

export async function openControlSocket(path: string, handlers: ControlHandlers): Promise<ControlServer> {
  await assertNotRunning(path);
  await rm(path, { force: true });
  const sockets = new Set<Socket>();
  const server = createServer((socket) => {
    sockets.add(socket);
    socket.once("close", () => sockets.delete(socket));
    void (async () => {
      try {
        const value = await dispatch(handlers, controlRequestSchema.parse(JSON.parse(await readLine(socket))));
        socket.end(`${JSON.stringify({ ok: true, value })}\n`);
      } catch (error) {
        if (!socket.destroyed) socket.end(`${JSON.stringify({ ok: false, message: error instanceof Error ? error.message : "The command failed." })}\n`);
      }
    })();
  });
  await new Promise<void>((resolve, reject) => { server.once("error", reject); server.listen(path, resolve); });
  await chmod(path, 0o600);
  return { close: () => new Promise((resolve) => { server.close(() => resolve()); for (const socket of sockets) socket.destroy(); }) };
}
