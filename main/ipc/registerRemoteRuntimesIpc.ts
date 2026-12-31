import type { z } from "zod";
import type { RemoteTerminals } from "@main/types/remote-runtimes/terminals.types";
import type { RemoteEndpoint } from "@main/types/remote-runtimes/endpoint.types";
import type { RemoteTerminalAction, RemoteWorkbenchReply, RemoteAgentsReply, RemoteBotsReply, RemoteRoutinesReply, RemoteWorkspacesReply } from "@shared/types/remote-access/remoteRuntimes.types";
import { ExecutionCommandError } from "@main/execution/errors";
import { remoteRoutinesChannel, remoteRoutinesReplySchema, remoteRoutinesRequestSchema, remoteBotsChannel, remoteBotsReplySchema, remoteBotsRequestSchema, remoteWorkbenchChannel, remoteWorkbenchReplySchema, remoteWorkbenchRequestSchema, remoteTerminalChannel, remoteTerminalReplySchema, remoteTerminalRequestSchema, remoteServersChannel, remoteServersReplySchema, remoteServersRequestSchema, remoteAgentsChannel, remoteAgentsReplySchema, remoteAgentsRequestSchema, remoteBootChannel, remoteBootReplySchema, remoteBootRequestSchema, remoteWorkspacesChannel, remoteWorkspacesReplySchema, remoteWorkspacesRequestSchema, remoteRuntimesChannel, remoteRuntimesReplySchema, remoteRuntimesRequestSchema } from "@shared/remote-access/remoteRuntimes";
import type { RemoteRuntimesIpcDeps, RemoteRuntimesService } from "@main/types/remote-runtimes/service.types";
import type { RemoteRuntimesRequest, RemoteRuntimesView, RemoteServersRequest, ServerSetupOutcome } from "@shared/types/remote-access/remoteRuntimes.types";

function answer(service: RemoteRuntimesService, request: RemoteRuntimesRequest): RemoteRuntimesView | Promise<RemoteRuntimesView> {
  switch (request.kind) {
    case "view": return service.view();
    case "refresh": return service.refresh();
    case "rename": return service.rename(request.runtimeId, request.name);
    case "remove": return service.remove(request.runtimeId, request.uninstall);
  }
}

async function setUpServer(service: RemoteRuntimesService, request: RemoteServersRequest): Promise<ServerSetupOutcome> {
  if (request.kind !== "cancel") return service.setUpServer(request);
  service.cancelServerSetup();
  return { status: "cancelled" };
}

function applyTerminalAction(terminals: RemoteTerminals, terminalId: string, action: RemoteTerminalAction): string {
  switch (action.kind) {
    case "watch": return terminals.watch(terminalId);
    case "input": terminals.input(terminalId, action.data); return "";
    case "resize": terminals.resize(terminalId, { columns: action.columns, rows: action.rows }); return "";
    case "unwatch": terminals.unwatch(terminalId); return "";
  }
}

/** Lists the account's other computers; their threads use the ordinary conversation channels under each computer's ID. */
export function registerRemoteRuntimesIpc(deps: RemoteRuntimesIpcDeps): () => void {
  deps.ipc.handle(remoteRuntimesChannel, async (event, input) => {
    if (!deps.isAllowedSender(event)) return { ok: false, message: "This window cannot use your other computers" };
    const parsed = remoteRuntimesRequestSchema.safeParse(input);
    if (!parsed.success) return { ok: false, message: "This request for your other computers is not valid" };
    try { return remoteRuntimesReplySchema.parse({ ok: true, view: await answer(deps.service, parsed.data) }); }
    catch (error) { return { ok: false, message: error instanceof Error && error.message ? error.message : "Your other computers could not be updated" }; }
  });
  deps.ipc.handle(remoteBootChannel, async (event, input) => {
    if (!deps.isAllowedSender(event)) return { ok: false, message: "This window cannot use your other computers" };
    const parsed = remoteBootRequestSchema.safeParse(input);
    const endpoint = parsed.success ? deps.service.endpoint(parsed.data.runtimeId) : null;
    if (!endpoint) return { ok: false, message: "This computer is no longer on your account" };
    try { return remoteBootReplySchema.parse({ ok: true, boot: await endpoint.boot() }); }
    catch (error) { return { ok: false, message: error instanceof ExecutionCommandError ? error.message : "This computer's workspaces could not be read" }; }
  });
  deps.ipc.handle(remoteServersChannel, async (event, input) => {
    if (!deps.isAllowedSender(event)) return { ok: false, message: "This window cannot set up servers" };
    const parsed = remoteServersRequestSchema.safeParse(input);
    if (!parsed.success) return { ok: false, message: "This server request is not valid" };
    try { return remoteServersReplySchema.parse({ ok: true, outcome: await setUpServer(deps.service, parsed.data) }); }
    catch (error) { return { ok: false, message: error instanceof Error && error.message ? error.message : "The server could not be set up" }; }
  });
  /** Passes a request on to the computer it names. */
  const forward = <Request, Response>(channel: string, schema: z.ZodType<{ runtimeId: string; request: Request }>, reply: z.ZodType<RemoteBotsReply | RemoteRoutinesReply | RemoteWorkspacesReply | RemoteAgentsReply | RemoteWorkbenchReply>,
    failure: string, send: (endpoint: RemoteEndpoint, request: Request) => Promise<Response>): void => {
    deps.ipc.handle(channel, async (event, input) => {
      if (!deps.isAllowedSender(event)) return { ok: false, message: "This window cannot use your other computers" };
      const parsed = schema.safeParse(input);
      if (!parsed.success) return { ok: false, message: "This request for another computer is not valid" };
      const endpoint = deps.service.endpoint(parsed.data.runtimeId);
      if (!endpoint) return { ok: false, message: "This computer is no longer on your account" };
      try { return reply.parse({ ok: true, response: await send(endpoint, parsed.data.request) }); }
      catch (error) { return { ok: false, message: error instanceof ExecutionCommandError ? error.message : failure }; }
    });
  };
  forward(remoteWorkspacesChannel, remoteWorkspacesRequestSchema, remoteWorkspacesReplySchema, "This computer's workspaces could not be changed", (endpoint, request) => endpoint.workspaces(request));
  forward(remoteBotsChannel, remoteBotsRequestSchema, remoteBotsReplySchema, "This computer's bots could not be changed", (endpoint, request) => endpoint.botDefinitions(request));
  forward(remoteRoutinesChannel, remoteRoutinesRequestSchema, remoteRoutinesReplySchema, "This computer's routines could not be reached", (endpoint, request) => endpoint.routines(request));
  forward(remoteAgentsChannel, remoteAgentsRequestSchema, remoteAgentsReplySchema, "This computer's agents could not be reached", (endpoint, request) => endpoint.agentAccounts(request));
  forward(remoteWorkbenchChannel, remoteWorkbenchRequestSchema, remoteWorkbenchReplySchema, "That could not be done on this computer", (endpoint, request) => endpoint.workbench(request));
  deps.ipc.handle(remoteTerminalChannel, async (event, input) => {
    if (!deps.isAllowedSender(event)) return { ok: false, message: "This window cannot use your other computers" };
    const parsed = remoteTerminalRequestSchema.safeParse(input);
    if (!parsed.success) return { ok: false, message: "This terminal request is not valid" };
    const terminals = deps.service.terminals(parsed.data.runtimeId);
    if (!terminals) return { ok: false, message: "This computer is no longer on your account" };
    return remoteTerminalReplySchema.parse({ ok: true, output: applyTerminalAction(terminals, parsed.data.terminalId, parsed.data.action) });
  });
  return () => { for (const channel of [remoteBotsChannel, remoteRoutinesChannel, remoteWorkbenchChannel, remoteTerminalChannel, remoteServersChannel, remoteAgentsChannel, remoteRuntimesChannel, remoteBootChannel, remoteWorkspacesChannel]) deps.ipc.removeHandler(channel); };
}
