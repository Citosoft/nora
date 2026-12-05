import { validateResponse } from "@main/execution/decideCommand";
import type { AcpPendingRequest, AcpRequestDetails, AcpTurn } from "@main/types/execution/acp.types";
import type { RequestResponse, RuntimeRequest } from "@shared/types/conversation/contracts.types";

export class AcpRequests {
  private readonly pending = new Map<string, AcpPendingRequest>();
  private sequence = 0;

  constructor(private readonly now: () => string, private readonly lifetime: number) {}

  wait<T>(turn: AcpTurn, details: AcpRequestDetails, signal: AbortSignal, cancelled: T,
    answer: (response: RequestResponse) => T): Promise<T> {
    if (signal.aborted) return Promise.resolve(cancelled);
    const { snapshot, run } = turn.execution;
    const id = JSON.stringify([run.id, details.kind, details.nativeId, this.sequence++]);
    const now = this.now();
    const request: RuntimeRequest = { ...details, id, runId: run.id, attemptId: run.attemptId,
      status: "pending", createdAt: now, expiresAt: new Date(Date.parse(now) + this.lifetime).toISOString() };
    const base = { conversationId: snapshot.conversation.id, runId: run.id, attemptId: run.attemptId };
    return new Promise<T>((resolve) => {
      const settle = (outcome: T): void => {
        clearTimeout(timer);
        signal.removeEventListener("abort", expire);
        this.pending.delete(id);
        resolve(outcome);
      };
      const expire = (): void => {
        if (!this.pending.has(id)) return;
        settle(cancelled);
        try { turn.emit({ ...base, kind: "request-expired", eventId: `expired:${id}`, requestId: id }); } catch { /* The run already ended. */ }
      };
      const timer = setTimeout(expire, this.lifetime);
      timer.unref();
      signal.addEventListener("abort", expire, { once: true });
      this.pending.set(id, {
        attemptId: run.attemptId,
        nativeId: details.nativeId,
        respond(response) { validateResponse(request, response); settle(answer(response)); },
        resolveExternally(response) {
          validateResponse(request, response);
          settle(answer(response));
          try { turn.emit({ ...base, kind: "request-resolved", eventId: `resolved:${id}`, requestId: id }); } catch { /* The run already ended. */ }
        },
        cancel: () => settle(cancelled)
      });
      try { turn.emit({ ...base, kind: "request", eventId: `request:${id}`, request }); }
      catch { settle(cancelled); }
    });
  }

  respond(id: string, attemptId: string, response: RequestResponse): void {
    const pending = this.pending.get(id);
    if (!pending || pending.attemptId !== attemptId) throw new Error("Native request expired");
    pending.respond(response);
  }

  resolveByNativeId(nativeId: string, response: RequestResponse): boolean {
    for (const pending of this.pending.values()) {
      if (pending.nativeId === nativeId) {
        pending.resolveExternally(response);
        return true;
      }
    }
    return false;
  }

  cancel(attemptId?: string): void {
    for (const pending of this.pending.values()) {
      if (attemptId === undefined || pending.attemptId === attemptId) pending.cancel();
    }
  }
}
