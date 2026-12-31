import { retryCommands } from "@/components/app/logic/retryRun";
import type { ConversationSummary } from "@shared/types/conversation/queries.types";
import type { NativeWorkspace } from "@shared/types/personalization/workspaces.types";
import { applyThreadSettlement } from "./settlement";
import type { ThreadWorkspaceInternals } from "@/components/app/types/thread-workspace/internals.types";
import type { ThreadDocumentRuntime, ThreadLayout, ThreadWorkspaceStore } from "@/components/app/types/thread-workspace/state.types";
import { createDraftIntent, deliverDraftIntent } from "@/components/app/logic/nativeDraftIntent";
import { compactContextCommand } from "@/components/app/logic/contextUsage";
import { ConversationAccessError } from "@shared/conversations/errors";
import { sameProviderBinding } from "@shared/conversations/providerBinding";
import { directDraft } from "@/components/app/logic/directChats";
import { workspaceForThread } from "./checkouts";
import { readIpcErrorMessage } from "@/components/app/logic/ipcErrorMessage";

/** Clear saved pending intents whose run already appears in host summaries, proving delivery succeeded. */
export function reconcilePendingDocuments(layout: ThreadLayout, summaries: readonly ConversationSummary[],
  runtimes: Readonly<Record<string, ThreadDocumentRuntime>>, now: string): { layout: ThreadLayout; clearedIds: readonly string[] } | null {
  const byConversation = new Map(summaries.map((summary) => [summary.conversation.id, summary]));
  const clearedIds: string[] = [];
  const documents = layout.documents.map((document) => {
    const intent = document.pending;
    if (!intent || runtimes[document.id]?.busy) return document;
    const summary = byConversation.get(intent.submit.conversationId);
    if (!summary || summary.latestRun?.id !== intent.submit.runId) return document;
    clearedIds.push(document.id);
    const provider = intent.create?.provider ?? intent.submit.providerChange?.next ?? document.provider;
    return { ...document, target: { kind: "thread" as const, conversationId: intent.submit.conversationId },
      provider, text: "", attachments: [], threadReferences: [], pending: null, updatedAt: now };
  });
  return clearedIds.length ? { layout: { ...layout, documents }, clearedIds } : null;
}

/**
 * Reconciles persisted open documents and focus whose `workspaceId` points at a pre-unification native ID
 * (such as `personal:local` or a legacy UUID) using the host's current summaries and workspace list.
 */
export function reconcileDocumentWorkspaces(
  layout: ThreadLayout,
  summaries: readonly ConversationSummary[],
  workspaces: readonly NativeWorkspace[]
): ThreadLayout | null {
  if (!workspaces.length) return null;
  const knownWorkspaceIds = new Set(workspaces.map((entry) => entry.id));
  const personalWorkspaceId = workspaces.find((entry) => entry.kind === "personal")?.id ?? null;
  const byConversation = new Map(summaries.map((summary) => [summary.conversation.id, summary]));

  const remappedIds = new Map<string, string>();
  const legacyPersonalId = `personal:${layout.environmentId}`;
  if (personalWorkspaceId && personalWorkspaceId !== legacyPersonalId) {
    remappedIds.set(legacyPersonalId, personalWorkspaceId);
  }
  for (const document of layout.documents) {
    if (document.target.kind !== "thread" || knownWorkspaceIds.has(document.workspaceId)) continue;
    const summary = byConversation.get(document.target.conversationId);
    const targetWorkspaceId = summary && !summary.conversation.direct ? summary.conversation.workspace.projectId : null;
    if (targetWorkspaceId && knownWorkspaceIds.has(targetWorkspaceId)) {
      remappedIds.set(document.workspaceId, targetWorkspaceId);
    }
  }

  let changed = false;
  const documents = layout.documents.map((document) => {
    if (document.target.kind === "thread") {
      const summary = byConversation.get(document.target.conversationId);
      const targetWorkspaceId = summary && !summary.conversation.direct ? summary.conversation.workspace.projectId : null;
      if (targetWorkspaceId && targetWorkspaceId !== document.workspaceId && knownWorkspaceIds.has(targetWorkspaceId)) {
        changed = true;
        return { ...document, workspaceId: targetWorkspaceId };
      }
    }
    if (!knownWorkspaceIds.has(document.workspaceId)) {
      const mapped = remappedIds.get(document.workspaceId);
      if (mapped && mapped !== document.workspaceId) {
        changed = true;
        return { ...document, workspaceId: mapped };
      }
    }
    return document;
  });

  let focusedWorkspaceId = layout.focusedWorkspaceId;
  const activeDocument = layout.activeId ? documents.find((entry) => entry.id === layout.activeId) : null;
  if (activeDocument && activeDocument.workspaceId !== focusedWorkspaceId) {
    focusedWorkspaceId = activeDocument.workspaceId;
    changed = true;
  } else if (focusedWorkspaceId && !knownWorkspaceIds.has(focusedWorkspaceId)) {
    const mapped = remappedIds.get(focusedWorkspaceId);
    if (mapped && mapped !== focusedWorkspaceId) {
      focusedWorkspaceId = mapped;
      changed = true;
    }
  }

  return changed ? { ...layout, focusedWorkspaceId, documents } : null;
}

/** Persist exact command identities before IPC, retaining them after uncertain or lost replies. */
export function createThreadSubmission(internal: ThreadWorkspaceInternals): Pick<ThreadWorkspaceStore, "submit" | "discardPending" | "execute" | "quickReply" | "retryRun" | "handoverProvider" | "compact"> {
  const { deps } = internal;
  return {
    async submit(id) {
      const state = internal.snapshot();
      const document = state.layout.documents.find((entry) => entry.id === id);
      const runtime = internal.runtime(id);
      if (!document || runtime.busy) return;
      internal.setRuntime(id, { busy: true, error: null });
      let created = false;
      try {
        const owner = state.boot.workspaces.find((entry) => entry.id === document.workspaceId);
        if (!owner || owner.workspace.environmentId !== state.boot.environmentId) throw new Error("The owning workspace is unavailable. Your draft has been retained.");
        if (document.target.kind === "draft" && document.checkoutId && !owner.checkouts?.some((entry) => entry.checkoutId === document.checkoutId)) {
          throw new Error("The chosen worktree is no longer available. Pick another checkout; your draft has been retained.");
        }
        const workspace = workspaceForThread(owner, { checkoutId: document.checkoutId });
        const binding = runtime.readyBinding;
        let intent = document.pending;
        if (!intent) {
          if (!binding || (!document.text.trim() && !document.attachments?.length && !document.threadReferences?.length)) throw new Error("Choose a ready model and enter an instruction before sending.");
          const target = document.target;
          const currentProvider = target.kind === "thread" ? state.summaries.find((entry) => entry.conversation.id === target.conversationId)?.conversation.provider : undefined;
          if (document.target.kind === "thread" && !currentProvider) throw new Error("Reload this chat before sending. Its provider could not be confirmed.");
          intent = createDraftIntent({ conversationId: document.target.kind === "thread" ? document.target.conversationId : null, currentProvider,
            source: document.source, workspace, ...(document.additionalDirectories?.length ? { additionalDirectories: document.additionalDirectories } : {}), provider: binding, role: document.role, ...(document.group ? { group: document.group } : {}), ...(directDraft(state, document, workspace) ?? {}), text: document.text, attachments: document.attachments, threadReferences: document.threadReferences }, deps.nextId);
        }
        created = !intent.create;
        if (!internal.save({ ...state.layout, documents: state.layout.documents.map((entry) => entry.id === id ? { ...entry, pending: intent } : entry) })) return;
        const conversationId = await deliverDraftIntent(deps.client, intent, () => { created = true; });
        const latest = internal.snapshot();
        const submittedProvider = intent.create?.provider ?? intent.submit.providerChange?.next ?? binding;
        internal.save({ ...latest.layout, documents: latest.layout.documents.map((entry) => entry.id === id
          ? { ...entry, target: { kind: "thread", conversationId }, additionalDirectories: undefined, provider: submittedProvider ?? entry.provider, text: "", attachments: [], threadReferences: [], pending: null, updatedAt: deps.now() } : entry) });
        internal.refresh();
      } catch (cause) {
        // These typed rejections guarantee no transition was admitted for the rejected command.
        // Keep the editable draft (promoting to the created thread if create already succeeded); uncertain delivery keeps its identity.
        if (cause instanceof ConversationAccessError && ["invalid", "conflict", "missing", "environment"].includes(cause.code)) {
          const latest = internal.snapshot();
          const current = latest.layout.documents.find((entry) => entry.id === id);
          if (current?.pending) {
            const promoted = current.target.kind === "draft" && created;
            const nextDocument = {
              ...current,
              ...(promoted ? { target: { kind: "thread" as const, conversationId: current.pending.submit.conversationId },
                provider: current.pending.create?.provider ?? current.provider } : {}),
              pending: null
            };
            internal.save({ ...latest.layout, documents: latest.layout.documents.map((entry) => entry.id === id ? nextDocument : entry) });
            internal.refresh();
          }
        }
        internal.setRuntime(id, { error: readIpcErrorMessage(cause, "Delivery was not confirmed. Retry checks the saved instruction identity.") });
      }
      finally { internal.setRuntime(id, { busy: false }); }
    },
    discardPending(id) {
      const state = internal.snapshot();
      const document = state.layout.documents.find((entry) => entry.id === id);
      if (!document?.pending || internal.runtime(id).busy) return;
      const conversationId = document.pending.submit.conversationId;
      const created = document.target.kind === "draft"
        && state.summaries.some((entry) => entry.conversation.id === conversationId);
      const nextDocument = {
        ...document,
        ...(created ? { target: { kind: "thread" as const, conversationId }, provider: document.pending.create?.provider ?? document.provider } : {}),
        text: "",
        attachments: [],
        threadReferences: [],
        pending: null,
        updatedAt: deps.now()
      };
      internal.save({ ...state.layout, documents: state.layout.documents.map((entry) => entry.id === id ? nextDocument : entry) });
      internal.setRuntime(id, { error: null });
      internal.refresh();
    },
    /** Sends a one-click reply on an existing thread without disturbing any unsent draft text. */
    async quickReply(id, instruction) {
      const text = instruction.trim();
      const document = internal.snapshot().layout.documents.find((entry) => entry.id === id);
      if (!text || !document || document.target.kind !== "thread" || document.pending || internal.runtime(id).busy) return;
      internal.setRuntime(id, { busy: true, error: null });
      try {
        await deps.client.execute({ kind: "submit", commandId: deps.nextId(), conversationId: document.target.conversationId, runId: deps.nextId(), instruction: text });
        internal.refresh();
      }
      catch (cause) { internal.setRuntime(id, { error: readIpcErrorMessage(cause, "Could not send reply.") }); }
      finally { internal.setRuntime(id, { busy: false }); }
    },
    async retryRun(id, run, hasQueued) {
      const document = internal.snapshot().layout.documents.find((entry) => entry.id === id);
      if (document?.target.kind !== "thread" || document.target.conversationId !== run.conversationId || document.pending || internal.runtime(id).busy) return;
      internal.setRuntime(id, { busy: true, error: null });
      try {
        for (const command of retryCommands(run, hasQueued, deps.nextId)) await deps.client.execute(command);
      }
      catch (cause) { internal.setRuntime(id, { error: readIpcErrorMessage(cause, "The message could not be sent again.") }); }
      finally { internal.refresh(); internal.setRuntime(id, { busy: false }); }
    },
    /** Hands an idle thread over to a different provider and submits a continuation turn without disturbing unsent draft text. */
    async handoverProvider(id, expectedProvider, nextProvider, instruction) {
      const text = instruction.trim();
      const document = internal.snapshot().layout.documents.find((entry) => entry.id === id);
      if (!text || !document || document.target.kind !== "thread" || document.pending || internal.runtime(id).busy) {
        throw new Error("This thread is not ready to hand over right now.");
      }
      if (sameProviderBinding(expectedProvider, nextProvider)) {
        throw new Error("Choose a different provider to hand over to.");
      }
      internal.setRuntime(id, { busy: true, error: null });
      try {
        await deps.client.execute({
          kind: "submit",
          commandId: deps.nextId(),
          conversationId: document.target.conversationId,
          runId: deps.nextId(),
          instruction: text,
          providerChange: { expected: expectedProvider, next: nextProvider }
        });
        const latest = internal.snapshot();
        internal.save({
          ...latest.layout,
          documents: latest.layout.documents.map((entry) => entry.id === id
            ? { ...entry, provider: nextProvider, updatedAt: deps.now() } : entry)
        });
        internal.refresh();
      } catch (cause) {
        const message = readIpcErrorMessage(cause, "Could not hand over to the selected provider.");
        internal.setRuntime(id, { error: message });
        throw new Error(message);
      } finally {
        internal.setRuntime(id, { busy: false });
      }
    },
    /** Queues a context compaction run; it carries no draft text, so it bypasses the saved-instruction flow. */
    async compact(id) {
      const document = internal.snapshot().layout.documents.find((entry) => entry.id === id);
      if (!document || document.target.kind !== "thread" || document.pending || internal.runtime(id).busy) return;
      internal.setRuntime(id, { busy: true, error: null });
      try { await deps.client.execute(compactContextCommand(document.target.conversationId, deps.nextId)); internal.refresh(); }
      catch (cause) { internal.setRuntime(id, { error: readIpcErrorMessage(cause, "Context compaction could not be requested.") }); }
      finally { internal.setRuntime(id, { busy: false }); }
    },
    async execute(id, command) {
      const document = internal.snapshot().layout.documents.find((entry) => entry.id === id);
      if (!document || document.target.kind !== "thread" || document.target.conversationId !== command.conversationId || command.kind === "create" || command.kind === "submit" || internal.runtime(id).busy) return;
      internal.setRuntime(id, { busy: true, error: null });
      try {
        if (command.kind === "archive" || command.kind === "unarchive" || command.kind === "reset-direct") await applyThreadSettlement(internal, command);
        else await deps.client.execute(command);
        internal.refresh();
      }
      catch (cause) { internal.setRuntime(id, { error: readIpcErrorMessage(cause, "The thread command could not be delivered.") }); }
      finally { internal.setRuntime(id, { busy: false }); }
    }
  };
}
