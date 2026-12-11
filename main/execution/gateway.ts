import { z } from "zod";
import { gatewayReplySchema, readResultSchema } from "@shared/conversations/gateway";
import type { ConversationOutputRequest, ExecuteConversationRequest, ReadConversationRequest, ReadConversationResult, WatchConversationRequest, ConversationCursorHint,
  ConversationGatewayReply } from "@shared/ipc/types/conversationGateway.types";
import type { ConversationReplyValue, GatewayDependencies, WatchHandle } from "@main/types/execution/gateway.types";
import { ExecutionCommandError } from "./errors";

/** Validates the IPC input immediately and never returns raw transport/provider exceptions. */
export async function conversationReply<T>(schema: z.ZodType<T>, input: unknown,
  work: (request: T) => Promise<ConversationReplyValue>): Promise<ConversationGatewayReply> {
  const parsed = schema.safeParse(input);
  if (!parsed.success) return { ok: false, error: { code: "invalid", message: "Conversation request is invalid or uses an unsupported schema" } };
  try { return gatewayReplySchema.parse({ ok: true, value: await work(parsed.data) }); }
  catch (error) {
    return { ok: false, error: error instanceof ExecutionCommandError ? { code: error.code, message: error.message }
      : { code: "unavailable", message: "Conversation execution is unavailable; reconnect to its owning host" } };
  }
}

export class ConversationGateway {
  constructor(private readonly deps: GatewayDependencies) {}
  private host(environmentId: string) {
    const host = this.deps.resolveHost(environmentId);
    if (!host || host.environmentId !== environmentId) throw new ExecutionCommandError("environment", "The owning execution host is unavailable; reconnect to that environment");
    return host;
  }
  execute(request: ExecuteConversationRequest) { return this.host(request.environmentId).execute(request.command); }
  outputFilePath(request: ConversationOutputRequest): string {
    return this.host(request.environmentId).outputFilePath(request.conversationId, request.itemId, request.path);
  }
  async read(request: ReadConversationRequest): Promise<ReadConversationResult> {
    const host = this.host(request.environmentId);
    let result: ReadConversationResult;
    switch (request.kind) {
      case "external-sessions": result = { kind: "external-sessions", result: await host.externalSessions(request.providerKind, request.instanceId, request.workspace) }; break;
      case "header": result = { kind: "header", header: host.header(request.conversationId) }; break;
      case "thread-reference": result = { kind: "thread-reference", reference: await host.reference(request.conversationId) }; break;
      case "context": result = { kind: "context", context: await host.context(request.conversationId) }; break;
      case "summaries": result = { kind: "summaries", summaries: host.summaries(request.projectId) }; break;
      case "history": result = { kind: "history", page: host.conversationHistory(request) }; break;
      case "events": result = { kind: "events", page: host.history(request.conversationId, request.after, request.limit, request.excludeItems) }; break;
      case "catalog": result = { kind: "catalog", result: await host.catalog(request.providerKind, request.instanceId, request.workspace) }; break;
      case "outputs": result = { kind: "outputs", threads: host.outputs(request.projectId) }; break;
      case "output-file": result = { kind: "output-file", file: await host.outputFile(request.conversationId, request.itemId, request.path, request.size) }; break;
    }
    return readResultSchema.parse(result);
  }
  watch(request: WatchConversationRequest, onCursor: (hint: ConversationCursorHint) => void): WatchHandle {
    const STREAM_HINT_COALESCE_MS = 32;
    const host = this.host(request.environmentId);
    const cursor = host.eventCursor();
    let latest = cursor;
    let pendingMicrotask = false;
    let pendingTimer: ReturnType<typeof setTimeout> | null = null;
    let disposed = false;
    const emitHint = (): void => {
      if (disposed) return;
      try { onCursor({ schemaVersion: 1, environmentId: request.environmentId, watchId: request.watchId, cursor: latest }); }
      catch { disposed = true; clearPending(); cancel(); }
    };
    const clearPending = (): void => {
      if (pendingTimer !== null) {
        clearTimeout(pendingTimer);
        pendingTimer = null;
      }
    };
    const cancel = host.subscribe({ after: cursor, conversationId: request.conversationId, onError: () => { disposed = true; clearPending(); }, onEvent: (event) => {
      if (request.excludeItems && event.payload.kind === "item") return;
      latest = event.cursor;
      if (disposed) return;
      if (event.payload.kind !== "item") {
        // Lifecycle, run, and approval events flush immediately on the next microtask.
        clearPending();
        if (pendingMicrotask) return;
        pendingMicrotask = true;
        queueMicrotask(() => {
          pendingMicrotask = false;
          emitHint();
        });
        return;
      }
      if (pendingMicrotask || pendingTimer !== null) return;
      // Coalesce high-frequency streaming item deltas to ~30Hz IPC hints.
      pendingTimer = setTimeout(() => {
        pendingTimer = null;
        emitHint();
      }, STREAM_HINT_COALESCE_MS);
      pendingTimer.unref?.();
    } });
    return { receipt: { watchId: request.watchId, cursor }, cancel() { disposed = true; clearPending(); cancel(); } };
  }
}
