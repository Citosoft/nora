import type { Conversation, ConversationCommand, ConversationRun, RequestResponse, RuntimeRequest } from "@shared/types/conversation/contracts.types";
import type { Decision, DecisionContext } from "@main/types/execution/decisions.types";
import { ExecutionCommandError } from "./errors";
import { projectState } from "./projection";
import { isActiveRun } from "@shared/conversations/runActivity";
import { snapshotRole } from "@shared/personalization/profiles";
import { NORA_PROVIDER_KIND } from "@shared/providers/providerKinds";
import { areQuestionAnswersComplete } from "@shared/conversations/questionAnswers";
import { forceSteeringTarget, steeringTarget } from "./steeringAdmission";
import { sameProviderBinding } from "@shared/conversations/providerBinding";
import { formatProviderTransitionText } from "@shared/conversations/providerTransitionSummary";
import { applyMessagePin } from "./messagePins";
import { forceEndRun } from "./forceEndRun";
import { decideUndo } from "./decideUndo";
import { advanceQueue } from "./advanceQueue";
import { canMoveQueuedRun, moveQueuedRun } from "@shared/conversations/queueOrder";
import { hasMessageContent, pickMessageAttachments } from "@shared/conversations/messageAttachments";
import { isAbsoluteDirectoryPath, normalizeAdditionalDirectories } from "@shared/conversations/additionalDirectories";

/** A workspace a direct chat may work in: any for a global bot's chat, only its own for a workspace bot's. */
function assertDirectWorkspaceScope(direct: Conversation["direct"], workspaceId: string): NonNullable<Conversation["direct"]> {
  if (!direct) throw new ExecutionCommandError("invalid", "Only a direct chat has a working workspace");
  if (direct.scope.kind === "workspace" && direct.scope.workspaceId !== workspaceId) {
    throw new ExecutionCommandError("invalid", `${direct.name} only works in its own workspace`);
  }
  return direct;
}

export function validateResponse(request: RuntimeRequest, response: RequestResponse): void {
  if (request.kind === "approval" && response.kind === "approval") {
    if (request.options.some((option) => option.id === response.optionId)) return;
  }
  if (request.kind === "question" && response.kind === "question") {
    const questionIds = new Set(request.questions.map((question) => question.id));
    if (Object.keys(response.answers).every((key) => questionIds.has(key))
      && areQuestionAnswersComplete(request.questions, response.answers)) return;
  }
  throw new ExecutionCommandError("invalid", "Response is not one of this request's supported choices");
}

/** The permission policy an approval answer moves the thread to, if the chosen option switches one. */
function respondedPolicySwitch(request: RuntimeRequest, response: RequestResponse): string | null {
  if (request.kind !== "approval" || response.kind !== "approval") return null;
  return request.options.find((option) => option.id === response.optionId)?.switchesPolicy ?? null;
}

export function decideCommand(command: ConversationCommand, context: DecisionContext): Decision {
  const decision: Decision = { events: [], effects: [] };
  let state = context.state;
  const add = (payload: Decision["events"][number]): void => {
    decision.events.push(payload);
    state = projectState(state, payload);
  };
  if (command.kind === "create") {
    if (state) throw new ExecutionCommandError("conflict", "Conversation already exists");
    if (command.initialInstruction && command.externalSessionId) throw new ExecutionCommandError("invalid", "Import history before sending an initial instruction");
    if (command.workspace.environmentId !== context.environmentId) {
      throw new ExecutionCommandError("environment", "Workspace belongs to a different execution host");
    }
    if (command.chatBranch && (!command.botId || !command.parentId)) throw new ExecutionCommandError("invalid", "Only a bot's child thread can be a branch");
    if (command.botId && command.role) throw new ExecutionCommandError("invalid", "A bot thread cannot also carry a role");
    if (command.botId !== context.bot?.botId) throw new ExecutionCommandError("invalid", "The bot for this thread could not be resolved");
    if (command.group && (command.botId || command.role)) throw new ExecutionCommandError("invalid", "A group chat cannot also be a bot thread or carry a role");
    if (!!command.group !== !!context.group || (command.group && command.provider.kind !== NORA_PROVIDER_KIND)) {
      throw new ExecutionCommandError("invalid", "The group chat's members could not be resolved");
    }
    if (command.direct && (command.group || command.botId || command.role)) throw new ExecutionCommandError("invalid", "A direct chat cannot also be a group, a bot thread or carry a role");
    if (!!command.direct !== !!context.direct || (command.direct && command.provider.kind !== NORA_PROVIDER_KIND)) {
      throw new ExecutionCommandError("invalid", "The bot for this chat could not be resolved");
    }
    if (context.direct?.scope.kind === "workspace" && context.direct.scope.workspaceId !== command.workspace.projectId) {
      throw new ExecutionCommandError("invalid", "A workspace bot's chat belongs to its own workspace");
    }
    if (command.additionalDirectories?.some((dir) => !isAbsoluteDirectoryPath(dir))) {
      throw new ExecutionCommandError("invalid", "Additional directories must be absolute paths");
    }
    const additionalDirectories = normalizeAdditionalDirectories(command.additionalDirectories, command.workspace.path);
    add({ kind: "conversation", conversation: {
      ...(command.source ? { source: command.source } : {}),
      id: command.conversationId, title: command.title, ...(command.done ? { done: command.done } : {}),
      // A chat never writes itself; only its work threads (or a group's writer member) may.
      workspace: context.group || context.direct ? { ...command.workspace, access: "read" } : command.workspace,
      ...(additionalDirectories.length && !context.group && !context.direct ? { additionalDirectories } : {}),
      role: command.role && !context.bot && !context.group && !context.direct ? snapshotRole(command.role) : null,
      ...(context.bot ? { bot: context.bot } : {}), ...(command.chatBranch ? { chatBranch: command.chatBranch } : {}), ...(context.group ? { group: context.group } : {}), ...(context.direct ? { direct: context.direct } : {}),
      provider: context.providerConnection !== undefined ? { ...command.provider, connection: context.providerConnection } : command.provider, parentId: command.parentId, nativeConversationId: null,
      archivedAt: null, queuePaused: false, createdAt: context.now, updatedAt: context.now
    } });
    if (command.initialInstruction) {
      if (!state) throw new ExecutionCommandError("invalid", "The initial thread state could not be created");
      const initial = decideCommand({ kind: "submit", commandId: command.commandId, conversationId: command.conversationId,
        runId: command.initialInstruction.runId, instruction: command.initialInstruction.instruction }, { ...context, state, steerFollowUp: "none" });
      decision.events.push(...initial.events);
      decision.effects.push(...initial.effects);
    }
    return decision;
  }
  if (command.kind === "fork") {
    if (state) throw new ExecutionCommandError("conflict", "Conversation already exists");
    if (!context.fork) throw new ExecutionCommandError("invalid", "Fork source could not be prepared");
    add({ kind: "conversation", conversation: context.fork.conversation });
    for (const run of context.fork.runs) add({ kind: "run", run });
    for (const item of context.fork.items) add({ kind: "item", item });
    return decision;
  }
  if (!state) throw new ExecutionCommandError("missing", "Conversation does not exist");
  if (command.kind === "rename") {
    // Renaming is bookkeeping, not activity: it leaves `updatedAt` alone so the thread keeps its place in recency-sorted lists.
    if (state.conversation.title !== command.title) add({ kind: "conversation", conversation: { ...state.conversation, title: command.title } });
    return decision;
  }
  if (command.kind === "set-access") {
    if (state.conversation.group || state.conversation.direct) {
      throw new ExecutionCommandError("invalid", "Group and direct chats keep read access; change a work thread instead.");
    }
    if (state.conversation.source?.kind === "workflow") {
      throw new ExecutionCommandError("invalid", "Workflow stage threads keep the access their stage defines.");
    }
    if (state.runs.some((entry) => isActiveRun(entry) || entry.state === "queued")) {
      throw new ExecutionCommandError("conflict", "Stop active work and clear the queue before changing workspace access.");
    }
    if (command.access === state.conversation.workspace.access) return decision;
    const workspace = { ...state.conversation.workspace, access: command.access };
    add({ kind: "conversation", conversation: { ...state.conversation, workspace, updatedAt: context.now } });
    return decision;
  }
  if (command.kind === "set-direct-workspace") {
    const direct = assertDirectWorkspaceScope(state.conversation.direct, command.workspaceId);
    // Like renaming, this is bookkeeping and leaves `updatedAt` alone.
    if (direct.workspaceId !== command.workspaceId) add({ kind: "conversation", conversation: { ...state.conversation, direct: { ...direct, workspaceId: command.workspaceId } } });
    return decision;
  }
  if (command.kind === "set-message-pin") {
    // Pinning is bookkeeping too, so it works on settled threads and leaves `updatedAt` alone.
    const outcome = applyMessagePin(state.conversation, command, context.pinTarget ?? null, context.now);
    if (outcome.kind === "invalid") throw new ExecutionCommandError("invalid", outcome.reason);
    if (outcome.kind === "changed") add({ kind: "conversation", conversation: { ...state.conversation, pinnedMessages: outcome.pins } });
    return decision;
  }
  if (command.kind === "reset-direct") {
    const direct = state.conversation.direct;
    if (!direct) throw new ExecutionCommandError("invalid", "Only a direct chat can be reset");
    if (direct.retiredAt) return decision;
    if (state.runs.some((entry) => isActiveRun(entry) || entry.state === "queued")) {
      throw new ExecutionCommandError("conflict", "Stop active work and remove queued messages before resetting this chat");
    }
    add({ kind: "conversation", conversation: { ...state.conversation, archivedAt: state.conversation.archivedAt ?? context.now, direct: { ...direct, retiredAt: context.now } } });
    return decision;
  }
  if (command.kind === "unarchive") {
    // A reset chat's bot already has a newer chat, and each bot keeps one.
    if (state.conversation.direct?.retiredAt) throw new ExecutionCommandError("conflict", "This chat was reset. Continue in the bot's current chat.");
    if (state.conversation.archivedAt) add({ kind: "conversation", conversation: { ...state.conversation, archivedAt: null, reopenedAt: context.now } });
    return decision;
  }
  if (command.kind === "stop-background-task") {
    const next = command.taskId
      ? state.backgroundTasks.filter((task) => task.id !== command.taskId)
      : [];
    if (next.length !== state.backgroundTasks.length) add({ kind: "background-tasks", tasks: next });
    return decision;
  }
  if (state.conversation.archivedAt) {
    if (command.kind === "archive") return decision;
    throw new ExecutionCommandError("conflict", "This thread is settled. Reopen it before continuing");
  }
  // Undo restores files only, so it neither changes the transcript's turns nor starts queued work.
  if (command.kind === "undo-turn") return decideUndo(command, state, context.undoTarget, context.now);
  const initial = state;
  const run = "runId" in command ? initial.runs.find((entry) => entry.id === command.runId) : undefined;
  const putRun = (next: ConversationRun): void => add({ kind: "run", run: { ...next, updatedAt: context.now } });
  switch (command.kind) {
    case "set-additional-directories": {
      if (initial.conversation.group || initial.conversation.direct) {
        throw new ExecutionCommandError("invalid", "Group and direct chats do not attach additional directories; change a work thread instead.");
      }
      if (command.additionalDirectories.some((dir) => !isAbsoluteDirectoryPath(dir))) {
        throw new ExecutionCommandError("invalid", "Additional directories must be absolute paths");
      }
      const next = normalizeAdditionalDirectories(command.additionalDirectories, initial.conversation.workspace.path);
      const current = initial.conversation.additionalDirectories ?? [];
      if (next.length === current.length && next.every((dir, index) => dir === current[index])) return decision;
      const { additionalDirectories: _previous, ...rest } = initial.conversation;
      add({ kind: "conversation", conversation: { ...rest, ...(next.length ? { additionalDirectories: next } : {}), updatedAt: context.now } });
      return decision;
    }
    case "submit": {
      if (command.compactionDeadline && command.action !== "compact") throw new ExecutionCommandError("invalid", "Only automatic compaction can have a deadline");
      if (command.workspaceId) assertDirectWorkspaceScope(initial.conversation.direct, command.workspaceId);
      if (run) throw new ExecutionCommandError("conflict", "Instruction identity already exists");
      if (!hasMessageContent(command)) throw new ExecutionCommandError("invalid", "Enter an instruction or attach a file before sending");
      const change = command.providerChange;
      if (change && (command.action || !context.providerTransition || !sameProviderBinding(change.expected, initial.conversation.provider)
        || !sameProviderBinding(context.providerTransition.handoff.previousProvider, change.expected) || sameProviderBinding(change.expected, change.next))) {
        throw new ExecutionCommandError("conflict", "The provider handoff does not match this chat. Reload before changing providers.");
      }
      const hasQueued = initial.runs.some((entry) => entry.state === "queued");
      const activeRuns = initial.runs.filter(isActiveRun);
      const emptyPausedQueue = initial.conversation.queuePaused && !command.action && !hasQueued && activeRuns.length === 0;
      const queuedWhileStopping = !command.action && !hasQueued && activeRuns.length > 0 && activeRuns.every((entry) => entry.state === "stopping");
      const conversation = { ...initial.conversation, ...(change ? { provider: context.providerTransition?.provider ?? change.next, nativeConversationId: null,
        pendingHandoffRunId: command.runId, context: null } : {}),
        ...(queuedWhileStopping ? { priorityRunId: command.runId } : {}),
        queuePaused: !change && !emptyPausedQueue && !queuedWhileStopping && initial.conversation.queuePaused, updatedAt: context.now };
      add({ kind: "conversation", conversation });
      if (change) add({ kind: "item", item: { kind: "milestone", id: JSON.stringify([command.runId, "provider-change"]), runId: command.runId, createdAt: context.now,
        text: formatProviderTransitionText(change.expected, conversation.provider),
        transition: { from: change.expected, to: conversation.provider } } });
      putRun({ id: command.runId, conversationId: command.conversationId, instruction: command.instruction, ...pickMessageAttachments(command),
        provider: conversation.provider,
        ...(change && context.providerTransition ? { handoff: context.providerTransition.handoff } : {}),
        ...(command.action ? { action: command.action } : {}),
        ...(command.workspaceId ? { workspaceId: command.workspaceId } : {}),
        ...(command.chatText ? { chatText: command.chatText } : {}),
        ...(command.compactionDeadline ? { compactionDeadline: command.compactionDeadline } : {}),
        ...(command.budget ? { budget: command.budget } : {}),
        attemptId: JSON.stringify([command.conversationId, command.runId, 1]), nativeTurnId: null,
        state: "queued", createdAt: context.now, updatedAt: context.now, failure: null, usage: null, review: "pending" });
      if (!command.action && !change) {
        const nativeTarget = context.steerFollowUp === "native" ? steeringTarget(initial) : null;
        if (nativeTarget) {
          const steering = decideCommand({ kind: "steer-queued", commandId: command.commandId, conversationId: command.conversationId,
            runId: command.runId, targetRunId: nativeTarget.id }, { ...context, state });
          decision.events.push(...steering.events); decision.effects.push(...steering.effects);
          return decision;
        }
        const forceTarget = context.steerFollowUp === "force" ? forceSteeringTarget(initial) : null;
        if (forceTarget) {
          const steering = decideCommand({ kind: "force-steer-queued", commandId: command.commandId, conversationId: command.conversationId,
            runId: command.runId }, { ...context, state });
          decision.events.push(...steering.events); decision.effects.push(...steering.effects);
          return decision;
        }
      }
      break;
    }
    case "edit-queued":
    case "remove-queued": {
      if (!run || run.state !== "queued") throw new ExecutionCommandError("conflict", "Only unsent queued instructions can be edited or removed");
      if (run.action && command.kind === "edit-queued") {
        throw new ExecutionCommandError("conflict", run.action === "compact" ? "Context compaction has no instruction to edit" : "A background task's report has no instruction to edit");
      }
      if (run.steering === "pending" || (run.steering && command.kind === "edit-queued")) throw new ExecutionCommandError("conflict", "Confirm steering delivery before editing this message");
      if (command.kind === "edit-queued") {
        if (!hasMessageContent({ ...run, instruction: command.instruction })) throw new ExecutionCommandError("invalid", "A queued message needs an instruction or an attachment");
        putRun({ ...run, instruction: command.instruction });
      }
      else {
        add({ kind: "remove-run", runId: run.id });
        if (initial.conversation.priorityRunId === run.id) {
          add({ kind: "conversation", conversation: { ...initial.conversation, priorityRunId: undefined, updatedAt: context.now } });
        }
      }
      break;
    }
    case "move-queued": {
      const queued = initial.runs.filter((entry) => entry.state === "queued");
      if (!run || run.state !== "queued" || !canMoveQueuedRun(run, initial.conversation.priorityRunId)) {
        throw new ExecutionCommandError("conflict", "Only messages still waiting in the queue can be moved");
      }
      if (command.beforeRunId !== null && !queued.some((entry) => entry.id === command.beforeRunId)) {
        throw new ExecutionCommandError("conflict", "The queue changed before this message could be moved. Try again.");
      }
      const next = moveQueuedRun(queued, run.id, command.beforeRunId);
      const from = next.findIndex((entry, index) => entry.id !== queued[index].id);
      if (from < 0) return decision;
      // Stored runs and every client keep runs in arrival order, so the changed part of the queue is added again in its new order.
      for (const entry of next.slice(from)) {
        add({ kind: "remove-run", runId: entry.id });
        add({ kind: "run", run: entry });
      }
      return decision;
    }
    case "steer-queued": {
      const target = initial.runs.find((entry) => entry.id === command.targetRunId);
      if (!run || run.state !== "queued" || run.steering || run.action || !target || steeringTarget(initial)?.id !== target.id) {
        throw new ExecutionCommandError("conflict", "Steering requires an unsent message and a confirmed running turn");
      }
      putRun({ ...run, steering: "pending", failure: null });
      decision.effects.push({ id: JSON.stringify([command.commandId, "steer"]), conversationId: command.conversationId, runId: target.id,
        attemptId: target.attemptId, status: "pending", action: { kind: "steer", queuedRunId: run.id, instruction: run.instruction, ...pickMessageAttachments(run) } });
      return decision;
    }
    case "force-steer-queued": {
      if (!run || run.state !== "queued" || run.steering || run.action) {
        throw new ExecutionCommandError("conflict", "Force steering requires an unsent queued message");
      }
      const active = initial.runs.find(isActiveRun);
      if (!active) {
        add({ kind: "conversation", conversation: { ...initial.conversation, queuePaused: false, priorityRunId: run.id, updatedAt: context.now } });
        break;
      }
      if (active.state === "stopping" || active.state === "recovering") {
        forceEndRun(active, initial, context, decision, add, putRun, run.id);
        break;
      }
      if (active.state === "starting") {
        const start = context.admission.unfinishedEffects().find((effect) => effect.conversationId === command.conversationId
          && effect.attemptId === active.attemptId && effect.action.kind === "start" && effect.status === "pending");
        if (start) {
          putRun({ ...active, state: "interrupted", review: "unavailable" });
          add({ kind: "conversation", conversation: { ...initial.conversation, queuePaused: false, priorityRunId: run.id, updatedAt: context.now } });
          decision.effects.push({ ...start, status: "done" });
          break;
        }
      }
      putRun({ ...active, state: "stopping" });
      for (const request of initial.requests.filter((entry) => entry.runId === active.id && ["pending", "responding"].includes(entry.status))) {
        add({ kind: "request", request: { ...request, status: "expired" } });
      }
      add({ kind: "conversation", conversation: { ...initial.conversation, queuePaused: false, priorityRunId: run.id, updatedAt: context.now } });
      decision.effects.push({ id: JSON.stringify([active.attemptId, "interrupt"]), conversationId: command.conversationId,
        runId: active.id, attemptId: active.attemptId, status: "pending", action: { kind: "interrupt" } });
      return decision;
    }
    case "continue-queue":
      add({ kind: "conversation", conversation: { ...initial.conversation, queuePaused: false, updatedAt: context.now } });
      break;
    case "reconcile":
      if (!run || run.state !== "recovering") throw new ExecutionCommandError("conflict", "Only uncertain execution needs a native status check");
      if (!context.admission.unfinishedEffects().some((effect) => effect.conversationId === command.conversationId && effect.attemptId === run.attemptId
        && effect.action.kind === "reconcile" && effect.status !== "done")) {
        decision.effects.push({ id: JSON.stringify([run.attemptId, "reconcile", command.commandId]), conversationId: command.conversationId,
          runId: run.id, attemptId: run.attemptId, status: "pending", action: { kind: "reconcile" } });
      }
      add({ kind: "conversation", conversation: { ...initial.conversation, updatedAt: context.now } });
      return decision;
    case "archive":
      if (initial.runs.some((entry) => isActiveRun(entry) || entry.state === "queued")) {
        throw new ExecutionCommandError("conflict", "Stop active work and remove queued instructions before settling this thread");
      }
      add({ kind: "conversation", conversation: { ...initial.conversation, archivedAt: context.now } });
      return decision;
    case "interrupt":
      if (run?.state === "queued" && !run.steering) {
        putRun({ ...run, state: "interrupted", review: "unavailable" });
        return decision;
      }
      if (!run || !isActiveRun(run)) {
        throw new ExecutionCommandError("conflict", "No active turn is available to interrupt");
      }
      // Stopping or recovering means a cooperative stop already failed or cannot be confirmed; end locally.
      if (run.state === "stopping" || run.state === "recovering") {
        forceEndRun(run, initial, context, decision, add, putRun);
        advanceQueue(state, context.now, decision, add);
        return decision;
      }
      if (run.state === "starting") {
        const start = context.admission.unfinishedEffects().find((effect) => effect.conversationId === command.conversationId
          && effect.attemptId === run.attemptId && effect.action.kind === "start" && effect.status === "pending");
        if (start) {
          putRun({ ...run, state: "interrupted", review: "unavailable" });
          add({ kind: "conversation", conversation: { ...initial.conversation, queuePaused: true, priorityRunId: undefined, updatedAt: context.now } });
          decision.effects.push({ ...start, status: "done" });
          return decision;
        }
      }
      putRun({ ...run, state: "stopping" });
      for (const request of initial.requests.filter((entry) => entry.runId === run.id && ["pending", "responding"].includes(entry.status))) {
        add({ kind: "request", request: { ...request, status: "expired" } });
      }
      add({ kind: "conversation", conversation: { ...initial.conversation, queuePaused: true, priorityRunId: undefined, updatedAt: context.now } });
      decision.effects.push({ id: JSON.stringify([run.attemptId, "interrupt"]), conversationId: command.conversationId,
        runId: run.id, attemptId: run.attemptId, status: "pending", action: { kind: "interrupt" } });
      return decision;
    case "respond": {
      const request = initial.requests.find((entry) => entry.id === command.requestId);
      const owner = request && initial.runs.find((entry) => entry.id === request.runId);
      if (!request || request.status !== "pending" || Date.parse(request.expiresAt) <= Date.parse(context.now)
        || !owner || owner.attemptId !== request.attemptId || !["awaiting-approval", "awaiting-input"].includes(owner.state)) {
        throw new ExecutionCommandError("expired", "This native request is no longer answerable");
      }
      validateResponse(request, command.response);
      const switched = respondedPolicySwitch(request, command.response);
      if (switched) add({ kind: "conversation", conversation: { ...initial.conversation,
        provider: { ...initial.conversation.provider, permissionPolicy: switched }, updatedAt: context.now } });
      add({ kind: "request", request: { ...request, status: "responding" } });
      decision.effects.push({ id: JSON.stringify([request.attemptId, request.id, "respond"]), conversationId: command.conversationId,
        runId: request.runId, attemptId: request.attemptId, status: "pending",
        action: { kind: "respond", requestId: request.id, response: command.response } });
      return decision;
    }
  }
  advanceQueue(state, context.now, decision, add);
  return decision;
}
