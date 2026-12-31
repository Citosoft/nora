import { z } from "zod";
import { gatewayReplySchema } from "@shared/conversations/gateway";
import type { ConversationOutputRequest, ExecuteConversationRequest, ReadConversationRequest, ReadConversationResult, WatchConversationRequest, ConversationCursorHint,
  ConversationGatewayReply } from "@shared/ipc/types/conversationGateway.types";
import type { ConversationReplyValue, GatewayDependencies, WatchHandle } from "@main/types/execution/gateway.types";
import { ExecutionCommandError } from "./errors";
import { requireEndpoint, requireLocalServices } from "./resolveEndpoint";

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
  execute(request: ExecuteConversationRequest) { return requireEndpoint(this.deps, request.environmentId).execute(request.command); }
  outputFilePath(request: ConversationOutputRequest): string {
    return requireLocalServices(this.deps, request.environmentId).outputFilePath(request.conversationId, request.itemId, request.path);
  }
  read(request: ReadConversationRequest): Promise<ReadConversationResult> { return requireEndpoint(this.deps, request.environmentId).read(request); }
  watch(request: WatchConversationRequest, onCursor: (hint: ConversationCursorHint) => void): WatchHandle {
    const STREAM_HINT_COALESCE_MS = 32;
    const endpoint = requireEndpoint(this.deps, request.environmentId);
    const cursor = endpoint.cursor();
    let latest = cursor;
    let pendingMicrotask = false;
    let pendingTimer: ReturnType<typeof setTimeout> | null = null;
    let disposed = false;
    const hint = (): ConversationCursorHint => ({ schemaVersion: 1, environmentId: request.environmentId, watchId: request.watchId, cursor: latest });
    const emitHint = (): void => {
      if (disposed) return;
      try { onCursor(hint()); }
      catch { disposed = true; clearPending(); cancel(); }
    };
    const clearPending = (): void => {
      if (pendingTimer !== null) {
        clearTimeout(pendingTimer);
        pendingTimer = null;
      }
    };
    const cancel = endpoint.watch({ conversationId: request.conversationId, onClosed: () => {
      if (disposed) return;
      disposed = true; clearPending();
      onCursor({ ...hint(), closed: true });
    }, onChange: (change) => {
      if (request.excludeItems && change.item) return;
      latest = change.cursor;
      if (disposed) return;
      if (!change.item) {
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
