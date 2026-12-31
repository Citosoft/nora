import { noraToolsStatus } from "@shared/nora-tools/catalog";
import type { NativeBoot } from "@shared/ipc/types/personalizationGateway.types";
import type { ThreadHost } from "@shared/types/remote-access/threadHost.types";
import { LOCAL_ENVIRONMENT_ID } from "@shared/conversations/environment";
import type { ReadConversationRequest, ReadConversationResult } from "@shared/ipc/types/conversationGateway.types";
import type { Conversation, ConversationCommand, ConversationEvent, ConversationRun, TimelineItem, WorkspaceRef } from "@shared/types/conversation/contracts.types";
import type { InboxItem, InboxSnapshot } from "@shared/types/inbox/inbox.types";
import type { MessageAttachments } from "@shared/types/conversation/messageAttachments.types";
import { ExecutionCommandError } from "@main/execution/errors";

/*
 * Every computer calls itself "local", so two of them would be indistinguishable here. These functions swap that name for
 * the computer's own ID on the way in and back again on the way out. Only the typed fields that carry an environment are
 * touched, because widget and tool data can hold any JSON. A new contract field holding an environment needs adding here.
 */

type Owned = { environmentId: string };

function toHost<T extends Owned>(runtimeId: string, value: T, refusal: string): T {
  if (value.environmentId !== runtimeId) throw new ExecutionCommandError("environment", refusal);
  return { ...value, environmentId: LOCAL_ENVIRONMENT_ID };
}
const workspaceToHost = (runtimeId: string, workspace: WorkspaceRef): WorkspaceRef => toHost(runtimeId, workspace, "This workspace is on a different computer.");

export function commandToHost(runtimeId: string, command: ConversationCommand): ConversationCommand {
  switch (command.kind) {
    case "create": return { ...command, workspace: workspaceToHost(runtimeId, command.workspace) };
    case "submit":
      if (command.attachments?.length) throw new ExecutionCommandError("invalid", "Files can't be attached to threads on another computer yet.");
      return command.threadReferences ? { ...command, threadReferences: command.threadReferences.map((reference) =>
        toHost(runtimeId, reference, "Only chats on the same computer as this thread can be attached to it.")) } : command;
    default: return command;
  }
}

export function readToHost(runtimeId: string, request: ReadConversationRequest): ReadConversationRequest {
  switch (request.kind) {
    case "external-sessions":
    case "catalog": return { ...request, environmentId: LOCAL_ENVIRONMENT_ID, workspace: workspaceToHost(runtimeId, request.workspace) };
    default: return { ...request, environmentId: LOCAL_ENVIRONMENT_ID };
  }
}

const owned = <T extends Owned>(runtimeId: string, value: T): T => ({ ...value, environmentId: runtimeId });
const conversation = (runtimeId: string, value: Conversation): Conversation => ({ ...value, workspace: owned(runtimeId, value.workspace) });
const withReferences = <T extends MessageAttachments>(runtimeId: string, value: T): T => value.threadReferences
  ? { ...value, threadReferences: value.threadReferences.map((reference) => owned(runtimeId, reference)) } : value;
const run = (runtimeId: string, value: ConversationRun): ConversationRun => withReferences(runtimeId, value);
const item = (runtimeId: string, value: TimelineItem): TimelineItem => value.kind === "message" ? withReferences(runtimeId, value) : value;

function event(runtimeId: string, value: ConversationEvent): ConversationEvent {
  const { payload } = value;
  switch (payload.kind) {
    case "conversation": return { ...value, payload: { ...payload, conversation: conversation(runtimeId, payload.conversation) } };
    case "run": return { ...value, payload: { ...payload, run: run(runtimeId, payload.run) } };
    case "item": return { ...value, payload: { ...payload, item: item(runtimeId, payload.item) } };
    case "remove-run":
    case "request":
    case "background-tasks": return value;
  }
}

export function resultFromHost(runtimeId: string, result: ReadConversationResult): ReadConversationResult {
  switch (result.kind) {
    case "header": return result.header ? { ...result, header: { ...result.header, conversation: conversation(runtimeId, result.header.conversation),
      activeRuns: result.header.activeRuns.map((entry) => run(runtimeId, entry)), queuedRuns: result.header.queuedRuns.map((entry) => run(runtimeId, entry)) } } : result;
    case "thread-reference": return { ...result, reference: owned(runtimeId, result.reference) };
    case "summaries": return { ...result, summaries: result.summaries.map((entry) => ({ ...entry, conversation: conversation(runtimeId, entry.conversation) })) };
    case "history": return { ...result, page: result.page.scope === "timeline" ? { ...result.page, items: result.page.items.map((entry) => item(runtimeId, entry)) }
      : { ...result.page, runs: result.page.runs.map((entry) => run(runtimeId, entry)) } };
    case "events": return { ...result, page: { ...result.page, events: result.page.events.map((entry) => event(runtimeId, entry)) } };
    case "outputs": return { ...result, threads: result.threads.map((thread) => ({ ...thread, items: thread.items.map((entry) => item(runtimeId, entry)) })) };
    case "external-sessions":
    case "context":
    case "catalog":
    case "output-file": return result;
  }
}

/** Another computer's inbox. Organisation items belong to the account and are already in this computer's own. */
export function inboxFromHost(runtimeId: string, { items }: InboxSnapshot): InboxSnapshot {
  return { items: items.flatMap((entry): InboxItem[] => {
    switch (entry.kind) {
      case "request":
      case "outcome": return [{ ...entry, conversation: conversation(runtimeId, entry.conversation) }];
      case "workflow":
      case "connector":
      case "alert": return [entry];
      case "org-approval":
      case "org-thread": return [];
    }
  }) };
}

/** Another computer's workspaces, providers and bots, in the shape this window uses for its own. */
export function bootFromHost(runtimeId: string, { cursor, workspaces, providers, sharedBots, personalization }: ThreadHost): NativeBoot {
  return { environmentId: runtimeId, cursor, providers, sharedBots, personalization, noraTools: noraToolsStatus("idle"),
    workspaces: workspaces.map((entry) => ({ ...entry, workspace: owned(runtimeId, entry.workspace),
      ...(entry.checkouts ? { checkouts: entry.checkouts.map((checkout) => owned(runtimeId, checkout)) } : {}) })) };
}
