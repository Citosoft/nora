import { importedHistoryEvents } from "./externalImport";
import { conversationCommandSchema, workspaceRefSchema } from "@shared/conversations/contracts";
import type { CommandReceipt, ContextReading, ContextUsage, ConversationCommand, ConversationEvent, ConversationSnapshot, EventPayload, WorkspaceRef } from "@shared/types/conversation/contracts.types";
import type { ActiveSubscription, EngineDependencies, EventSubscription } from "@main/types/execution/engine.types";
import type { StoreTransaction, ExecutionEffect } from "@main/types/execution/store.types";
import type { ProviderUpdate } from "@main/types/execution/provider.types";
import { decideCommand } from "./decideCommand";
import { decideUpdate } from "./decideUpdate";
import { ExecutionCommandError } from "./errors";
import { isActiveRun } from "@shared/conversations/runActivity";
import { providerUpdateSchema } from "./providerUpdateSchema";
import { commandFingerprint } from "./commandIdentity";
import { finalizeReview } from "./finalizeReview";
import { finalizeSteering } from "./finalizeSteering";
import type { SteeringResult } from "@main/types/execution/steering.types";
import { recoverExecution } from "./recoverExecution";
import { conversationReviewSchema } from "@shared/conversations/review";
import type { ConversationReview } from "@shared/types/conversation/review.types";
import type { CheckpointCapture, UndoOutcome } from "@main/types/execution/checkpoints.types";
import { pruneCheckpoints } from "./checkpoints/retention";
import { finalizeUndo } from "./finalizeUndo";
import { resolveUndoTarget } from "./decideUndo";
import { turnUndoStateSchema } from "@shared/conversations/turnUndo";
import { invalidateOverlappingBaselines, mayBeWriting, recordCheckpoint } from "./checkpoints/record";
import { hasPendingCheckpointReview } from "./checkpoints/admission";
import type { PreparedCommand } from "@main/types/execution/preparedCommand.types";
import { assertTransitionIdle } from "./provider-transition/admission";
import { decideFollowUp } from "./decideFollowUp";
import type { ProviderFollowUp } from "@main/types/execution/followUp.types";
import type { ProviderBackgroundTasks } from "@main/types/execution/backgroundTasks.types";
import { sameBackgroundTasks } from "@shared/conversations/backgroundTasks";

export class ConversationEngine {
  private readonly subscriptions = new Set<ActiveSubscription>();
  private latestPublishedCursor = 0;
  constructor(private readonly deps: EngineDependencies) {}

  private commitEvents(transaction: StoreTransaction, conversationId: string, at: string, payloads: EventPayload[]): { cursor: number; events: ConversationEvent[] } {
    const events: ConversationEvent[] = [];
    for (const payload of payloads) {
      const event = transaction.appendEvent(this.deps.nextId(), conversationId, at, payload);
      transaction.project(event);
      events.push(event);
    }
    return { cursor: events.at(-1)?.cursor ?? transaction.cursor(), events };
  }

  /** Durable retry lookup precedes filesystem preparation, so retries survive later workspace changes. */
  receipt(input: ConversationCommand): CommandReceipt | null {
    this.deps.assertOwnership();
    const command = conversationCommandSchema.parse(input);
    const previous = this.deps.store.receipt(JSON.stringify(["command", command.conversationId, command.commandId]));
    if (!previous) return null;
    if (previous.fingerprint !== commandFingerprint(command)) throw new ExecutionCommandError("conflict", "Command ID was already used with different content");
    return previous.receipt;
  }

  /** `prepared` carries host-resolved inputs that are not part of the command's durable identity. */
  execute(input: ConversationCommand, prepared: PreparedCommand = {}): CommandReceipt {
    this.deps.assertOwnership();
    const { workspace: preparedWorkspace, role: preparedRole, bot, group, direct, importedHistory, fork, steerFollowUp = "none", providerTransition, providerConnection } = prepared;
    const command = conversationCommandSchema.parse(input);
    const decisionCommand = command.kind === "create"
      ? { ...command, ...(preparedWorkspace ? { workspace: workspaceRefSchema.parse(preparedWorkspace) } : {}),
        ...(preparedRole && !command.botId && !command.group && !command.direct ? { role: preparedRole } : {}) } : command;
    const fingerprint = commandFingerprint(command);
    const key = JSON.stringify(["command", command.conversationId, command.commandId]);
    let committed: ConversationEvent[] = [];
    const result = this.deps.store.transaction((transaction) => {
      const previous = transaction.receipt(key);
      if (previous) {
        if (previous.fingerprint !== fingerprint) throw new ExecutionCommandError("conflict", "Command ID was already used with different content");
        return previous.receipt;
      }
      const now = this.deps.now();
      if (command.kind === "create" && command.externalSessionId) {
        if (!importedHistory || importedHistory.nativeConversationId !== command.externalSessionId) throw new ExecutionCommandError("invalid", "External history must be verified by its provider before importing");
        const existing = transaction.summaries().find(({ conversation }) => conversation.nativeConversationId === command.externalSessionId
          && conversation.provider.kind === command.provider.kind && conversation.provider.instanceId === command.provider.instanceId);
        if (existing) {
          if (existing.conversation.archivedAt) throw new ExecutionCommandError("conflict", "This conversation is settled in Nora. Reopen it from the Settled view");
          const receipt = { commandId: command.commandId, conversationId: existing.conversation.id, cursor: transaction.cursor(), acceptedAt: now };
          transaction.putReceipt({ key, fingerprint, receipt });
          return receipt;
        }
      }
      const state = transaction.state(command.conversationId, "runId" in command ? command.runId : undefined);
      if (command.kind === "submit" && command.providerChange) {
        assertTransitionIdle(transaction, command.conversationId);
        if (!providerTransition || state?.cursor !== providerTransition.cursor) throw new ExecutionCommandError("conflict", "The chat changed while preparing the handoff. Retry the saved instruction.");
      }
      const decision = decideCommand(decisionCommand, { now, environmentId: this.deps.store.environmentId, state,
        steerFollowUp, providerTransition, providerConnection, bot, group, direct, fork,
        pinTarget: decisionCommand.kind === "set-message-pin" && decisionCommand.pinned ? transaction.item(decisionCommand.conversationId, decisionCommand.itemId) : undefined,
        undoTarget: decisionCommand.kind === "undo-turn" ? resolveUndoTarget(transaction, decisionCommand.conversationId, decisionCommand.runId) : undefined,
        admission: transaction });
      const created = decision.events.find((event) => event.kind === "conversation");
      const events = command.kind === "create" && importedHistory && created?.kind === "conversation"
        ? importedHistoryEvents(created.conversation, importedHistory) : decision.events;
      const batch = this.commitEvents(transaction, command.conversationId, now, events);
      committed = batch.events;
      for (const effect of decision.effects) {
        if (effect.action.kind === "interrupt" && effect.action.force) transaction.interruptCheckpoint(effect.conversationId, effect.runId);
        transaction.putEffect(effect);
      }
      const receipt = { commandId: command.commandId, conversationId: command.conversationId, cursor: batch.cursor, acceptedAt: now };
      transaction.putReceipt({ key, fingerprint, receipt });
      return receipt;
    });
    if (committed.length) this.publish(committed);
    return result;
  }

  applyGeneratedTitle(conversationId: string, expectedTitle: string, title: string): void {
    this.deps.assertOwnership();
    const normalized = title.trim().slice(0, 60);
    if (!normalized) return;
    let committed: ConversationEvent[] = [];
    this.deps.store.transaction((transaction) => {
      const conversation = transaction.state(conversationId)?.conversation;
      if (!conversation || conversation.archivedAt || conversation.title !== expectedTitle || conversation.title === normalized) return;
      const at = this.deps.now();
      committed = this.commitEvents(transaction, conversationId, at, [{ kind: "conversation",
        conversation: { ...conversation, title: normalized, updatedAt: at } }]).events;
    });
    if (committed.length) this.publish(committed);
  }

  accept(input: ProviderUpdate): void {
    this.deps.assertOwnership();
    const parsed = providerUpdateSchema.safeParse(input);
    if (!parsed.success) throw new ExecutionCommandError("invalid", "Provider update did not match the execution protocol");
    const update = parsed.data;
    const commandId = JSON.stringify(["provider", update.conversationId, update.attemptId, update.eventId]);
    const fingerprint = commandFingerprint(update);
    let committed: ConversationEvent[] = [];
    this.deps.store.transaction((transaction) => {
      const previous = transaction.receipt(commandId);
      if (previous) {
        if (previous.fingerprint !== fingerprint) throw new ExecutionCommandError("conflict", "Provider event identity was reused with different content");
        return;
      }
      const snapshot = transaction.state(update.conversationId, update.runId);
      if (!snapshot) throw new ExecutionCommandError("missing", "Provider update has no owning conversation");
      const now = this.deps.now();
      const decision = decideUpdate(snapshot, update, { now, environmentId: this.deps.store.environmentId, state: snapshot,
        admission: transaction,
        previousItem: update.kind === "item" ? transaction.item(update.conversationId, update.item.id) : null,
        previousRequest: update.kind === "request" ? transaction.request(update.conversationId, update.request.id) : null });
      if (decision.events.some((payload) => payload.kind === "run" && payload.run.state === "recovering")) {
        transaction.interruptCheckpoint(update.conversationId, update.runId);
      }
      const batch = this.commitEvents(transaction, update.conversationId, now, decision.events);
      committed = batch.events;
      for (const effect of decision.effects) transaction.putEffect(effect);
      transaction.putReceipt({ key: commandId, fingerprint, receipt: { commandId, conversationId: update.conversationId, cursor: batch.cursor, acceptedAt: now } });
    });
    if (committed.length) this.publish(committed);
  }

  /** Queues a run for a turn the runtime started by itself. Returns false when the conversation can no longer take it. */
  acceptFollowUp(followUp: ProviderFollowUp): boolean {
    this.deps.assertOwnership();
    const key = JSON.stringify(["follow-up", followUp.conversationId, followUp.followUpId]);
    const fingerprint = commandFingerprint({ ...followUp, provider: { ...followUp.provider } });
    let committed: ConversationEvent[] = [];
    const accepted = this.deps.store.transaction((transaction) => {
      const previous = transaction.receipt(key);
      if (previous) {
        if (previous.fingerprint !== fingerprint) throw new ExecutionCommandError("conflict", "Follow-up identity was reused with different content");
        return true;
      }
      const now = this.deps.now();
      const decision = decideFollowUp(transaction.state(followUp.conversationId), followUp, now);
      if (!decision) return false;
      const batch = this.commitEvents(transaction, followUp.conversationId, now, decision.events);
      committed = batch.events;
      for (const effect of decision.effects) transaction.putEffect(effect);
      transaction.putReceipt({ key, fingerprint, receipt: { commandId: key, conversationId: followUp.conversationId, cursor: batch.cursor, acceptedAt: now } });
      return true;
    });
    if (committed.length) this.publish(committed);
    return accepted;
  }

  /** Replaces the conversation's live background-task list; works while idle so the thread can show work between turns. */
  acceptBackgroundTasks(update: ProviderBackgroundTasks): void {
    this.deps.assertOwnership();
    let committed: ConversationEvent[] = [];
    this.deps.store.transaction((transaction) => {
      const state = transaction.state(update.conversationId);
      if (!state) return;
      if (sameBackgroundTasks(state.backgroundTasks, update.tasks)) return;
      const now = this.deps.now();
      committed = this.commitEvents(transaction, update.conversationId, now, [{ kind: "background-tasks", tasks: update.tasks }]).events;
    });
    if (committed.length) this.publish(committed);
  }

  snapshot(conversationId: string): ConversationSnapshot | null { return this.deps.store.snapshot(conversationId); }
  execution(conversationId: string, runId: string) { return this.deps.store.execution(conversationId, runId); }
  isStarting(conversationId: string, runId: string, attemptId: string): boolean {
    return this.deps.store.state(conversationId, runId)?.runs.some((run) => run.id === runId && run.attemptId === attemptId && run.state === "starting") ?? false;
  }
  checkpoint(conversationId: string, runId: string) { return this.deps.store.checkpoint(conversationId, runId); }
  checkpointBlob(hash: string): Buffer | null { return this.deps.store.checkpointBlob(hash); }
  item(conversationId: string, itemId: string) { return this.deps.store.item(conversationId, itemId); }

  /** A new baseline starts a turn, which is when the oldest retained turns fall out of undo's reach. */
  recordCheckpoint(effectId: string, phase: "baseline" | "final", capture: CheckpointCapture): boolean {
    this.deps.assertOwnership();
    const recorded = this.deps.store.transaction((transaction) => {
      const saved = recordCheckpoint(transaction, effectId, phase, capture);
      const effect = transaction.effect(effectId);
      if (saved && phase === "baseline" && effect) pruneCheckpoints(transaction, effect.conversationId, this.deps.now(), this.deps.nextId);
      return saved;
    });
    this.publish();
    if (recorded && phase === "final") this.deps.onEffectsUnblocked?.();
    return recorded;
  }

  pinCheckpointBlobs(conversationId: string, runId: string, contents: readonly Uint8Array[]): void {
    this.deps.assertOwnership();
    this.deps.store.transaction((transaction) => transaction.pinCheckpointBlobs(conversationId, runId, contents));
  }

  claimEffect(allowed?: readonly ExecutionEffect["action"]["kind"][]): ExecutionEffect | null {
    this.deps.assertOwnership();
    // Skip opening a BEGIN IMMEDIATE write transaction when no pending effect matches.
    const hasPending = this.deps.store.unfinishedEffects().some(
      (effect) => effect.status === "pending" && (!allowed || allowed.includes(effect.action.kind))
    );
    if (!hasPending) return null;
    return this.deps.store.transaction((transaction) => {
      for (const effect of transaction.unfinishedEffects()) {
        if (effect.status !== "pending") continue;
        if (allowed && !allowed.includes(effect.action.kind)) continue;
        const snapshot = transaction.state(effect.conversationId, effect.runId);
        const run = snapshot?.runs.find((entry) => entry.id === effect.runId && entry.attemptId === effect.attemptId);
        const reviewable = run && !isActiveRun(run) && run.state !== "queued" && run.review === "pending";
        if (effect.action.kind === "undo") {
          if (!run || !snapshot) { transaction.putEffect({ ...effect, status: "done" }); continue; }
          // Admission refused busy checkouts. A turn sent since waits at its start for this undo, so only a turn already writing is waited out.
          if (snapshot.runs.some((entry) => mayBeWriting(transaction, entry))) continue;
          const claimed = { ...effect, status: "claimed" as const };
          transaction.putEffect(claimed); return claimed;
        }
        if (effect.action.kind === "steer" && run) {
          const claimed = { ...effect, status: "claimed" as const };
          transaction.putEffect(claimed); return claimed;
        }
        const forceStop = effect.action.kind === "interrupt" && effect.action.force && run?.state === "interrupted";
        if (!run || (!forceStop && (effect.action.kind === "review" ? !reviewable : !isActiveRun(run)))) {
          transaction.putEffect({ ...effect, status: "done" }); continue;
        }
        if (run.state === "recovering" && effect.action.kind !== "reconcile") {
          transaction.putEffect({ ...effect, status: "done" }); continue;
        }
        if (effect.action.kind === "start" && run.state === "stopping") {
          transaction.putEffect({ ...effect, status: "done" });
          continue;
        }
        if (effect.action.kind === "start" && snapshot) {
          if (hasPendingCheckpointReview(transaction, snapshot.conversation.workspace)) continue;
          invalidateOverlappingBaselines(transaction, effect, snapshot.conversation.workspace);
        }
        if (effect.action.kind === "respond") {
          const { requestId } = effect.action;
          const request = snapshot?.requests.find((entry) => entry.id === requestId);
          if (!request || request.status !== "responding" || Date.parse(request.expiresAt) <= Date.parse(this.deps.now())) {
            transaction.putEffect({ ...effect, status: "done" });
            continue;
          }
        }
        const claimed = { ...effect, status: "claimed" as const };
        transaction.putEffect(claimed);
        return claimed;
      }
      return null;
    });
  }

  finishEffect(effectId: string): void {
    this.deps.assertOwnership();
    this.deps.store.transaction((transaction) => {
      const effect = transaction.effect(effectId);
      if (!effect || effect.status !== "claimed") throw new ExecutionCommandError("conflict", "Effect is not claimed");
      if (effect.action.kind === "review") throw new ExecutionCommandError("conflict", "Review evidence must be finalized before retiring its effect");
      if (effect.action.kind === "undo") throw new ExecutionCommandError("conflict", "Undo outcome must be recorded before retiring its effect");
      transaction.putEffect({ ...effect, status: "done" });
    });
  }

  finishSteering(effectId: string, result: SteeringResult): void {
    this.deps.assertOwnership();
    this.deps.store.transaction((transaction) => {
      const effect = transaction.effect(effectId);
      if (!effect || effect.action.kind !== "steer") throw new ExecutionCommandError("conflict", "Effect is not steering delivery");
      finalizeSteering(transaction, effect, result, this.deps.now(), this.deps.nextId);
    });
    this.publish();
  }

  /** Fills an unknown context from saved history; a live turn's reading always wins because it is newer. */
  /** Records the checkout's current branch so a thread follows a switch made in its own checkout. */
  followWorkspace(conversationId: string, current: WorkspaceRef): void {
    this.deps.assertOwnership();
    let committed: ConversationEvent[] = [];
    this.deps.store.transaction((transaction) => {
      const conversation = transaction.state(conversationId)?.conversation;
      if (!conversation || conversation.workspace.checkoutId !== current.checkoutId || conversation.workspace.branch === current.branch) return;
      // Following the checkout is not activity, so the conversation's updatedAt (and its sort position) stays put.
      committed = this.commitEvents(transaction, conversationId, this.deps.now(), [{ kind: "conversation",
        conversation: { ...conversation, workspace: { ...conversation.workspace, branch: current.branch } } }]).events;
    });
    if (committed.length) this.publish(committed);
  }

  recordContext(conversationId: string, reading: ContextReading): ContextUsage | null {
    this.deps.assertOwnership();
    let committed: ConversationEvent[] = [];
    const recorded = this.deps.store.transaction((transaction): ContextUsage | null => {
      const state = transaction.state(conversationId);
      if (!state) throw new ExecutionCommandError("missing", "Conversation does not exist");
      if (state.conversation.context !== undefined) return state.conversation.context;
      const now = this.deps.now();
      const context = { ...reading, updatedAt: now };
      // Measuring is not activity, so the conversation's updatedAt (and its sort position) stays put.
      committed = this.commitEvents(transaction, conversationId, now, [{ kind: "conversation", conversation: { ...state.conversation, context } }]).events;
      return context;
    });
    if (committed.length) this.publish(committed);
    return recorded;
  }

  finishReview(effectId: string, input: ConversationReview): void {
    this.deps.assertOwnership();
    const result = conversationReviewSchema.parse(input);
    this.deps.store.transaction((transaction) => {
      const effect = transaction.effect(effectId);
      if (!effect || effect.action.kind !== "review") throw new ExecutionCommandError("conflict", "Effect is not a review");
      if (effect.status === "done") return;
      if (effect.status !== "claimed") throw new ExecutionCommandError("conflict", "Review is not claimed");
      finalizeReview(transaction, effect, result, this.deps.now(), this.deps.nextId);
    });
    this.publish();
  }

  finishUndo(effectId: string, outcome: UndoOutcome): void {
    this.deps.assertOwnership();
    this.deps.store.transaction((transaction) => {
      const effect = transaction.effect(effectId);
      if (!effect || effect.action.kind !== "undo") throw new ExecutionCommandError("conflict", "Effect is not an undo");
      if (effect.status === "done") return;
      if (effect.status !== "claimed") throw new ExecutionCommandError("conflict", "Undo is not claimed");
      const at = this.deps.now();
      finalizeUndo(transaction, effect, turnUndoStateSchema.parse({ ...outcome, at }), at, this.deps.nextId);
    });
    this.publish();
  }

  expireRequests(): void {
    this.deps.assertOwnership();
    const states = this.deps.store.pendingRequestStates();
    if (!states.length) return;
    const now = Date.parse(this.deps.now());
    for (const snapshot of states) {
      for (const request of snapshot.requests) {
        if (!["pending", "responding"].includes(request.status) || Date.parse(request.expiresAt) > now) continue;
        this.accept({ kind: "request-expired", eventId: `expired:${request.id}`, conversationId: snapshot.conversation.id,
          runId: request.runId, attemptId: request.attemptId, requestId: request.id });
      }
    }
  }

  /** Invoke only after acquiring sole host ownership, before starting this host's workers. */
  recover(): void {
    this.deps.assertOwnership();
    this.deps.store.transaction((transaction) => {
      const now = this.deps.now();
      recoverExecution(transaction, now, this.deps.nextId);
    });
    this.publish();
  }

  subscribe(input: EventSubscription): () => void {
    const currentCursor = this.deps.store.cursor();
    if (!Number.isSafeInteger(input.after) || input.after < 0 || input.after > currentCursor) {
      throw new ExecutionCommandError("cursor", "Event cursor is unavailable; hydrate a new snapshot");
    }
    const subscription: ActiveSubscription = { ...input, cursor: input.after, draining: false };
    // Register before replay; reentrant writes are picked up by the same cursor drain.
    this.subscriptions.add(subscription);
    if (subscription.cursor < currentCursor) this.drain(subscription);
    return () => { this.subscriptions.delete(subscription); };
  }

  private drain(subscription: ActiveSubscription): void {
    if (subscription.draining) return;
    subscription.draining = true;
    try {
      while (this.subscriptions.has(subscription)) {
        const events = this.deps.store.events(subscription.cursor, 200, subscription.conversationId);
        if (!events.length) break;
        for (const event of events) {
          if (!this.subscriptions.has(subscription)) break;
          subscription.cursor = event.cursor;
          subscription.onEvent(event);
        }
      }
    } catch (error) {
      this.subscriptions.delete(subscription);
      try {
        subscription.onError(error instanceof Error ? error : new Error("Event subscription failed"));
      } catch {
        // Observers must never turn a committed command into an apparent rejection.
      }
    } finally { subscription.draining = false; }
  }

  private deliver(subscription: ActiveSubscription, committed?: readonly ConversationEvent[]): void {
    if (subscription.draining) return;
    if (!committed?.length || subscription.cursor !== committed[0].cursor - 1) {
      this.drain(subscription);
      return;
    }
    subscription.draining = true;
    let reentrant = false;
    try {
      for (const event of committed) {
        if (!this.subscriptions.has(subscription)) break;
        subscription.cursor = event.cursor;
        if (!subscription.conversationId || subscription.conversationId === event.conversationId) {
          subscription.onEvent(event);
        }
      }
      reentrant = this.subscriptions.has(subscription) && this.latestPublishedCursor > subscription.cursor;
    } catch (error) {
      this.subscriptions.delete(subscription);
      try {
        subscription.onError(error instanceof Error ? error : new Error("Event subscription failed"));
      } catch {
        // Observers must never turn a committed command into an apparent rejection.
      }
    } finally { subscription.draining = false; }
    if (reentrant) this.drain(subscription);
  }

  private publish(committed?: readonly ConversationEvent[]): void {
    const last = committed?.at(-1);
    if (last && last.cursor > this.latestPublishedCursor) this.latestPublishedCursor = last.cursor;
    else if (!last) this.latestPublishedCursor = Math.max(this.latestPublishedCursor, this.deps.store.cursor());
    for (const subscription of this.subscriptions) this.deliver(subscription, committed);
  }
}
