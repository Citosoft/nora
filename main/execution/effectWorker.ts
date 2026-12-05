import type { EmitProviderUpdate, ProviderResolver } from "@main/types/execution/provider.types";
import type { ExecutionEffect } from "@main/types/execution/store.types";
import type { WorkspaceRef } from "@shared/types/conversation/contracts.types";
import { isActiveRun } from "@shared/conversations/runActivity";
import { ConversationEngine } from "./engine";
import type { WorkspaceReviewer } from "@main/types/execution/review.types";
import type { TurnCheckpoints, UndoOutcome } from "@main/types/execution/checkpoints.types";
import { safeCapture } from "./checkpoints/safeCapture";
import { reviewExecution } from "./checkpoints/review";
import { undoExecution } from "./checkpoints/undo";
import type { EffectWorkerOptions } from "@main/types/execution/worker.types";
import { pickMessageAttachments } from "@shared/conversations/messageAttachments";

const CONTROL_TIMEOUT_MS = 15_000;

async function boundedControl<T>(work: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([work, new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error("Runtime control timed out")), CONTROL_TIMEOUT_MS);
      timer.unref();
    })]);
  } finally { clearTimeout(timer); }
}

export class EffectWorker {
  constructor(private readonly engine: ConversationEngine, private readonly providers: ProviderResolver,
    private readonly emit: EmitProviderUpdate = engine.accept.bind(engine),
    private readonly refreshWorkspace?: (workspace: WorkspaceRef) => Promise<WorkspaceRef>,
    private readonly reviewer: WorkspaceReviewer = async () => ({ status: "unavailable", reason: "unsupported" }),
    private readonly checkpoints?: TurnCheckpoints,
    private readonly options?: EffectWorkerOptions) {}

  /** Multiple calls may drain concurrently; claim is committed before any native side effect. */
  async runNext(allowed?: readonly ExecutionEffect["action"]["kind"][]): Promise<boolean> {
    const operation = this.beginNextEffect(allowed);
    if (!operation) return false;
    await operation;
    return true;
  }

  beginNextEffect(allowed?: readonly ExecutionEffect["action"]["kind"][], onClaim?: (effect: ExecutionEffect) => void, options?: { expireRequests?: boolean }): Promise<void> | null {
    if (options?.expireRequests !== false) this.engine.expireRequests();
    const effect = this.engine.claimEffect(allowed);
    if (!effect) return null;
    onClaim?.(effect);
    return this.perform(effect);
  }

  private async perform(effect: ExecutionEffect): Promise<void> {
    let snapshot = this.engine.execution(effect.conversationId, effect.runId);
    let run = snapshot?.runs.find((entry) => entry.id === effect.runId);
    if (!snapshot || !run) throw new Error("Claimed effect has no execution owner");
    if (effect.action.kind === "review") {
      const result = await reviewExecution(this.engine, effect, snapshot.conversation.workspace, this.reviewer, this.checkpoints);
      this.engine.finishReview(effect.id, result);
      return;
    }
    if (effect.action.kind === "undo") {
      let outcome: UndoOutcome;
      try { outcome = await undoExecution(this.engine, effect, effect.action.mode, snapshot.conversation.workspace, this.checkpoints); }
      catch { outcome = { status: "failed", message: "Undo stopped unexpectedly. Trying again is safe.", restored: [] }; }
      this.engine.finishUndo(effect.id, outcome);
      return;
    }
    if (effect.action.kind === "start") {
      const workspace = await this.followWorkspace(effect, snapshot.conversation.workspace);
      if (!workspace) return;
      if (this.checkpoints) {
        const capture = await safeCapture(this.checkpoints, workspace);
        this.engine.recordCheckpoint(effect.id, "baseline", capture);
        if (!await this.followWorkspace(effect, workspace)) return;
      }
      // Interruption can arrive while preparation awaits. No native instruction has been submitted.
      snapshot = this.engine.execution(effect.conversationId, effect.runId);
      run = snapshot?.runs.find((entry) => entry.id === effect.runId);
      if (!snapshot || !run) throw new Error("Prepared effect lost its execution owner");
      if (run.state !== "starting") {
        if (isActiveRun(run)) this.emit({ eventId: JSON.stringify([effect.id, "cancelled-before-start"]), conversationId: effect.conversationId,
          runId: effect.runId, attemptId: effect.attemptId, kind: "finished", status: "interrupted", failure: null, usage: null });
        this.engine.finishEffect(effect.id); return;
      }
    }
    const emit = this.emit;
    if (effect.action.kind === "start" && run.compactionDeadline &&
      (this.options?.idleCompactionMode() !== "before-expiry" || Date.parse(this.options.now()) >= Date.parse(run.compactionDeadline))) {
      emit({ kind: "item", eventId: "automatic-compaction-skipped", conversationId: effect.conversationId, runId: run.id, attemptId: run.attemptId,
        item: { kind: "milestone", id: JSON.stringify([run.id, "instruction"]), runId: run.id, createdAt: run.startedAt ?? run.createdAt,
          text: "Skipped automatic compaction: cache timing or preferences changed" } });
      emit({ kind: "finished", eventId: "automatic-compaction-skipped-result", conversationId: effect.conversationId, runId: run.id,
        attemptId: run.attemptId, status: "completed", failure: null, usage: null });
      this.engine.finishEffect(effect.id); return;
    }
    if (effect.action.kind === "steer") {
      try {
        const provider = this.providers.resolve(snapshot.conversation.provider.kind, snapshot.conversation.provider.instanceId);
        const result = run.state !== "running" || !provider.steer || !provider.capabilities.steering
          ? { status: "rejected" as const, message: "The turn is no longer available for steering. The message remains queued." }
          : await boundedControl(provider.steer({ snapshot, run }, { instruction: effect.action.instruction, ...pickMessageAttachments(effect.action) }));
        this.engine.finishSteering(effect.id, result);
      } catch {
        this.engine.finishSteering(effect.id, { status: "unconfirmed", message: "Steering delivery is unconfirmed. This message will not run automatically." });
      }
      return;
    }
    try {
      const provider = this.providers.resolve(snapshot.conversation.provider.kind, snapshot.conversation.provider.instanceId);
      const sourceRunId = snapshot.conversation.pendingHandoffRunId;
      const handoff = run.handoff ?? (sourceRunId ? this.engine.execution(effect.conversationId, sourceRunId)?.runs.find((entry) => entry.id === sourceRunId)?.handoff : undefined);
      const execution = { snapshot, run: handoff ? { ...run, handoff, instruction: `${handoff.context}\n\nCurrent instruction:\n${run.instruction}` } : run };
      switch (effect.action.kind) {
        case "start":
          if (run.action === "compact" && (!provider.capabilities.compaction || !snapshot.conversation.nativeConversationId)) {
            emit({ eventId: JSON.stringify([effect.id, "compaction-unsupported"]), conversationId: effect.conversationId,
              runId: effect.runId, attemptId: effect.attemptId, kind: "finished", status: "failed", usage: null,
              failure: { code: "unsupported", message: "This provider cannot compact this thread's context", retryable: false } });
            break;
          }
          if (run.action === "background-task" && !provider.followUps) {
            emit({ eventId: JSON.stringify([effect.id, "follow-up-unsupported"]), conversationId: effect.conversationId,
              runId: effect.runId, attemptId: effect.attemptId, kind: "finished", status: "failed", usage: null,
              failure: { code: "unsupported", message: "This provider cannot report background work in this thread", retryable: false } });
            break;
          }
          await provider.start(execution, emit, () => this.engine.isStarting(effect.conversationId, effect.runId, effect.attemptId)); break;
        case "interrupt":
          await boundedControl(effect.action.force && provider.forceInterrupt
            ? provider.forceInterrupt(execution) : provider.interrupt(execution, emit));
          break;
        case "reconcile": await boundedControl(provider.reconcile(execution, emit)); break;
        case "respond": {
          const { requestId } = effect.action;
          const request = snapshot.requests.find((entry) => entry.id === requestId);
          if (!request) throw new Error("Response effect has no native request");
          await boundedControl(provider.respond(execution, request, effect.action.response, emit));
          break;
        }
      }
      this.engine.finishEffect(effect.id);
    } catch {
      // A throw may occur after native acceptance. Preserve uncertainty rather than retrying.
      emit({ eventId: JSON.stringify([effect.id, "uncertain"]), conversationId: effect.conversationId,
        runId: effect.runId, attemptId: effect.attemptId, kind: "disconnected",
        failure: { code: "uncertain", message: "Provider connection failed; reconcile execution before retrying", retryable: false } });
      this.engine.finishEffect(effect.id);
    }
  }
  /** A branch switch inside the thread's checkout is followed; a missing or replaced checkout fails the turn. */
  private async followWorkspace(effect: ExecutionEffect, workspace: WorkspaceRef): Promise<WorkspaceRef | null> {
    try {
      const current = this.refreshWorkspace ? await this.refreshWorkspace(workspace) : workspace;
      this.engine.followWorkspace(effect.conversationId, current);
      return current;
    } catch {
      this.emit({ eventId: JSON.stringify([effect.id, "workspace"]), conversationId: effect.conversationId,
        runId: effect.runId, attemptId: effect.attemptId, kind: "finished", status: "failed", usage: null,
        failure: { code: "host", message: "Workspace is unavailable or has changed; review the checkout before retrying", retryable: true } });
      this.engine.finishEffect(effect.id); return null;
    }
  }

}
