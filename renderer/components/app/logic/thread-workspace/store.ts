import { sameProviderBinding } from "@shared/conversations/providerBinding";
import { COMPOSER_ATTACHMENT_MAX_COUNT } from "@shared/composerAttachments";
import { normalizeAdditionalDirectories } from "@shared/conversations/additionalDirectories";
import { appSidebarUndoStack } from "@/components/app/logic/sidebarUndoStack";
import { resetDirectChat, setThreadSettlement } from "./settlement";
import { createThreadReferences } from "./references";
import { importExternalSession, pinExternalSession } from "./externalSessions";
import { effectiveRole } from "@shared/personalization/profiles";
import { findChatBot } from "@shared/bots/noraChat";
import { threadLayoutSchema } from "./schema";
import { findDirectChat } from "@shared/bots/directChats";
import { emptyThreadLayout } from "./persistence";
import { focusLastViewed, rememberLastViewed } from "./lastViewed";
import { closeThreadDocument, createThreadDraft, focusThreadDocument, isEmptyDraft, openThreadDocument } from "./changes";
import type { ThreadWorkspaceDeps, ThreadWorkspaceStore, ThreadWorkspaceSnapshot, ThreadLayout, ThreadDocumentRuntime } from "@/components/app/types/thread-workspace/state.types";
import type { ThreadWorkspaceInternals } from "@/components/app/types/thread-workspace/internals.types";
import { createThreadSubmission, reconcileDocumentWorkspaces, reconcilePendingDocuments } from "./submission";
import { readIpcErrorMessage } from "@/components/app/logic/ipcErrorMessage";

/** Shared presentation owner. It holds drafts/views, never provider execution or transcript copies. */
export function createThreadWorkspaceStore(deps: ThreadWorkspaceDeps): ThreadWorkspaceStore {
  let layout = emptyThreadLayout(deps.boot.environmentId);
  let storageError: string | null = null;
  let corrupt = false;
  try {
    const restored = deps.persistence.read();
    if (restored) {
      const parsed = threadLayoutSchema.parse(restored);
      if (parsed.environmentId !== deps.boot.environmentId) throw new Error("Thread views belong to another execution host");
      layout = parsed;
    }
  }
  catch { corrupt = true; storageError = "Saved thread views could not be read. Their source has been preserved; fix or recover it before sending."; }
  let state: ThreadWorkspaceSnapshot = { boot: deps.boot, focusRevision: 0, unreadThreadIds: [], layout, summaries: [], runtime: {}, loading: true, error: null, storageError };
  let windowFocused = true, threadVisible = true;
  const listeners = new Set<() => void>();
  let users = 0, epoch = 0;
  let stop = (): void => {};
  const publish = (next: ThreadWorkspaceSnapshot): void => {
    const active = next.layout.documents.find((entry) => entry.id === next.layout.activeId);
    const viewedId = windowFocused && threadVisible && active?.target.kind === "thread" ? active.target.conversationId : null;
    // Unread updates come from the inbox; the thread on screen is read as soon as it is seen.
    const unread = deps.unread.unreadThreadIds();
    if (viewedId && unread.includes(viewedId)) deps.unread.markThreadRead(viewedId);
    state = { ...next, unreadThreadIds: viewedId ? unread.filter((id) => id !== viewedId) : unread };
    for (const listener of [...listeners]) { try { listener(); } catch { /* A view cannot change accepted execution. */ } }
  };
  const runtime = (id: string): ThreadDocumentRuntime => Object.hasOwn(state.runtime, id) ? state.runtime[id] : { busy: false, readyBinding: null, error: null };
  const setRuntime: ThreadWorkspaceInternals["setRuntime"] = (id, change) => publish({ ...state, runtime: { ...state.runtime, [id]: { ...runtime(id), ...change } } });
  const save = (requested: ThreadLayout): boolean => {
    const next = rememberLastViewed(state.layout, requested);
    const parsed = threadLayoutSchema.safeParse(next);
    if (!parsed.success) { publish({ ...state, storageError: "Thread view state is inconsistent and has not been saved." }); return false; }
    // Validation clones the entire layout; retain structural sharing in the live snapshot.
    if (corrupt) { publish({ ...state, layout: next }); return false; }
    try { deps.persistence.write(parsed.data); publish({ ...state, layout: next, storageError: null }); return true; }
    catch { publish({ ...state, layout: next, storageError: "Drafts could not be saved. Your text is retained here; retry when storage is available." }); return false; }
  };
  /** Focuses an open document; a direct chat moves to the target or focused workspace first, since it works in every workspace. */
  const focusDocumentHere = (
    document: ThreadLayout["documents"][number],
    followsUser: boolean,
    targetWorkspaceId?: string | null
  ): void => {
    const target = targetWorkspaceId ?? state.layout.focusedWorkspaceId;
    const here = followsUser && target && document.workspaceId !== target ? { ...document, workspaceId: target } : document;
    const layout = here === document ? state.layout : { ...state.layout, documents: state.layout.documents.map((entry) => entry.id === document.id ? here : entry) };
    save(focusThreadDocument(layout, here));
    publish({ ...state, focusRevision: state.focusRevision + 1 });
  };
  const openThreadInWorkspace = (conversationId: string, targetWorkspaceId?: string | null): string | null => {
    const summary = state.summaries.find((entry) => entry.conversation.id === conversationId);
    const existing = state.layout.documents.find((entry) => (entry.target.kind === "thread" && entry.target.conversationId === conversationId)
      || entry.pending?.submit.conversationId === conversationId);
    if (existing) {
      focusDocumentHere(existing, !!summary?.conversation.direct, targetWorkspaceId);
      return existing.id;
    }
    if (!summary || summary.conversation.workspace.environmentId !== state.boot.environmentId) {
      publish({ ...state, error: "This thread is unavailable on its owning host." }); return null;
    }
    const document = openThreadDocument(summary, `thread:${deps.nextId()}`, targetWorkspaceId ?? state.layout.focusedWorkspaceId);
    save(focusThreadDocument({ ...state.layout, documents: [...state.layout.documents, document] }, document)); publish({ ...state, focusRevision: state.focusRevision + 1 }); return document.id;
  };
  let pendingRefresh: Promise<void> | null = null;
  let reading = false;
  let dirty = false;
  // Share one read and follow it with a fresh snapshot if a change arrived while it was in flight.
  const refresh = (): Promise<void> => {
    if (pendingRefresh) {
      if (reading) dirty = true;
      return pendingRefresh;
    }
    const generation = epoch;
    pendingRefresh = Promise.resolve().then(async () => {
      try {
        do {
          if (generation !== epoch) return;
          dirty = false;
          reading = true;
          try {
            const summaries = await deps.client.summaries();
            if (generation === epoch && !dirty) {
              const reconciled = reconcilePendingDocuments(state.layout, summaries, state.runtime, deps.now());
              const nextRuntime = reconciled
                ? { ...state.runtime, ...Object.fromEntries(reconciled.clearedIds.map((id) => [id, { ...runtime(id), error: null }])) }
                : state.runtime;
              const workspaceReconciled = reconcileDocumentWorkspaces(reconciled?.layout ?? state.layout, summaries, state.boot.workspaces);
              const nextLayout = workspaceReconciled ?? reconciled?.layout ?? null;
              publish({ ...state, summaries, runtime: nextRuntime, loading: false, error: null });
              if (nextLayout) save(nextLayout);
            }
          } catch (cause) {
            if (generation === epoch && !dirty) publish({ ...state, loading: false, error: readIpcErrorMessage(cause, "Threads could not be loaded from their execution host.") });
          }
        } while (generation === epoch && dirty);
      } finally {
        if (generation === epoch) { pendingRefresh = null; reading = false; }
      }
    });
    return pendingRefresh;
  };
  const scheduleRefresh = (): void => { if (users) void refresh(); };
  const internal: ThreadWorkspaceInternals = { deps, snapshot: () => state, runtime, setRuntime, save, refresh: scheduleRefresh };
  const submission = createThreadSubmission(internal);
  const store: ThreadWorkspaceStore = {
    client: deps.client,
    async setSettled(target, settled) {
      await setThreadSettlement(internal, target, settled);
      await refresh();
      const conversationId = target.kind === "thread" ? target.conversationId : null;
      if (conversationId) {
        const title = state.summaries.find((entry) => entry.conversation.id === conversationId)?.conversation.title ?? "thread";
        appSidebarUndoStack.record({
          kind: "settle",
          label: settled ? `Settled "${title}"` : `Reopened "${title}"`,
          undo: async () => {
            await store.setSettled({ kind: "thread", conversationId }, !settled);
          }
        });
      }
    },
    async resetDirectChat(documentId) {
      const document = state.layout.documents.find((entry) => entry.id === documentId);
      if (document?.target.kind !== "thread") return;
      const { conversationId } = document.target;
      const botId = state.summaries.find((entry) => entry.conversation.id === conversationId)?.conversation.direct?.botId;
      if (!botId) return;
      await resetDirectChat(internal, conversationId);
      await refresh();
      // The retired chat no longer counts as the bot's, so this opens a fresh draft in its place.
      store.openDirect(document.workspaceId, botId);
    },
    async renameThread(conversationId, title) {
      await deps.client.execute({ kind: "rename", commandId: deps.nextId(), conversationId, title });
      await refresh();
    },
    resumeExternal: (workspaceId, session) => importExternalSession(deps, store, workspaceId, session),
    pinExternal: (workspaceId, session) => pinExternalSession(deps, store, workspaceId, session),
    snapshot: () => state,
    subscribe(listener) { listeners.add(listener); return () => { listeners.delete(listener); }; },
    start() {
      if (++users === 1) {
        epoch++; pendingRefresh = null; reading = false;
        const stopEvents = deps.client.subscribe({ after: state.boot.cursor, excludeItems: true, onEvent: (event) => { if (event.payload.kind !== "item") scheduleRefresh(); },
          onError: (cause) => publish({ ...state, error: cause.message }) });
        const stopUnread = deps.unread.subscribe(() => publish(state));
        stop = () => { stopEvents(); stopUnread(); };
        scheduleRefresh();
      }
      let closed = false;
      return () => { if (closed) return; closed = true; if (--users === 0) { epoch++; pendingRefresh = null; reading = false; stop(); } };
    },
    refresh,
    updateBoot(boot) {
      if (boot.environmentId !== state.boot.environmentId) throw new Error("Thread views cannot move between execution hosts.");
      if (state.boot === boot) return;
      publish({ ...state, boot });
      save({ ...state.layout, documents: state.layout.documents.map((entry) => entry.target.kind === "draft" && !entry.pending
        ? { ...entry, role: effectiveRole(boot.personalization, entry.workspaceId) ?? entry.role } : entry) });
    },
    openDraft(input) {
      try {
        const existing = !input.text && !input.provider && !input.source && !input.group ? state.layout.documents.find((entry) => entry.workspaceId === input.workspaceId
          && isEmptyDraft(entry) && entry.direct?.botId === input.direct?.botId) : undefined;
        const document = existing ?? createThreadDraft(state.boot, input, `draft:${deps.nextId()}`, deps.now());
        save(focusThreadDocument({ ...state.layout, documents: existing ? state.layout.documents : [...state.layout.documents, document] }, document));
        publish({ ...state, focusRevision: state.focusRevision + 1 });
        return document.id;
      } catch (cause) { publish({ ...state, error: readIpcErrorMessage(cause, "New thread could not be opened.") }); return null; }
    },
    openThread(conversationId) {
      return openThreadInWorkspace(conversationId);
    },
    openDirect(workspaceId, botId) {
      const bot = findChatBot(state.boot.personalization.bots, workspaceId, state.boot.sharedBots, botId);
      if (!bot) { publish({ ...state, error: "This bot is not available in this workspace." }); return null; }
      const chat = findDirectChat(state.summaries, bot);
      if (chat) return openThreadInWorkspace(chat.conversation.id, workspaceId);
      const draft = state.layout.documents.find((entry) => entry.target.kind === "draft" && entry.direct?.botId === botId);
      if (draft) { focusDocumentHere(draft, true, workspaceId); return draft.id; }
      return store.openDraft({ workspaceId, direct: { botId } });
    },
    focusDocument(id) {
      const document = state.layout.documents.find((entry) => entry.id === id);
      if (document) { save(focusThreadDocument(state.layout, document)); publish({ ...state, focusRevision: state.focusRevision + 1 }); }
    },
    focusWorkspace(id) {
      // Startup registers the restored workspace again; keep its saved selection, including an inactive thread surface.
      if (state.layout.focusedWorkspaceId === id) return;
      if (!state.boot.workspaces.some((entry) => entry.id === id)) return;
      save(focusLastViewed(state.layout, id, (document) => {
        if (document.target.kind === "draft") return !!document.direct;
        const { conversationId } = document.target;
        return !!state.summaries.find((entry) => entry.conversation.id === conversationId)?.conversation.direct;
      }));
    },
    clearWorkspaceFocus() {
      if (state.layout.focusedWorkspaceId === null && state.layout.activeId === null) return;
      save({ ...state.layout, focusedWorkspaceId: null, activeId: null });
    },
    setWindowFocused(focused) { windowFocused = focused; publish(state); },
    setThreadVisible(visible) { threadVisible = visible; publish(state); },
    deactivate() { save({ ...state.layout, activeId: null }); },
    showHome() {
      save({ ...state.layout, activeId: null });
      publish({ ...state, focusRevision: state.focusRevision + 1 });
    },
    closeDocument(id) {
      // An empty draft has nothing to come back to, so closing its tab discards it rather than leaving it in the thread list.
      const document = state.layout.documents.find((entry) => entry.id === id);
      if (document && isEmptyDraft(document) && !runtime(id).busy) { store.discardDraft(id); return; }
      save(closeThreadDocument(state.layout, id));
    },
    discardDraft(id) {
      const document = state.layout.documents.find((entry) => entry.id === id);
      if (!document || document.target.kind !== "draft") return;
      if (document.pending || runtime(id).busy) { setRuntime(id, { error: "Confirm delivery before discarding this instruction." }); return; }
      save({ ...closeThreadDocument(state.layout, id), documents: state.layout.documents.filter((entry) => entry.id !== id) });
    },
    addAttachments(id, attachments) {
      const document = state.layout.documents.find((entry) => entry.id === id);
      if (!document || document.pending || runtime(id).busy) return;
      const combined = [...(document.attachments ?? []), ...attachments];
      if (combined.length > COMPOSER_ATTACHMENT_MAX_COUNT) {
        setRuntime(id, { error: `Attach up to ${COMPOSER_ATTACHMENT_MAX_COUNT} files per instruction.` }); return;
      }
      save({ ...state.layout, documents: state.layout.documents.map((entry) => entry.id === id
        ? { ...entry, attachments: combined, updatedAt: deps.now() } : entry) });
    },
    removeAttachment(id, attachmentId) {
      const document = state.layout.documents.find((entry) => entry.id === id);
      if (!document || document.pending || runtime(id).busy) return;
      save({ ...state.layout, documents: state.layout.documents.map((entry) => entry.id === id
        ? { ...entry, attachments: entry.attachments?.filter((file) => file.id !== attachmentId), updatedAt: deps.now() } : entry) });
    },
    setText(id, text) {
      const document = state.layout.documents.find((entry) => entry.id === id);
      if (!document || document.pending || document.text === text) return;
      if (text.length > 2_000_000) { setRuntime(id, { error: "This draft exceeds the text limit." }); return; }
      save({ ...state.layout, documents: state.layout.documents.map((entry) => entry.id === id ? { ...entry, text, updatedAt: deps.now() } : entry) });
    },
    setBinding(id, binding, origin) {
      const document = state.layout.documents.find((entry) => entry.id === id);
      if (!document) return;
      const ready = runtime(id).readyBinding;
      if (ready !== binding && !(ready && binding && sameProviderBinding(ready, binding))) setRuntime(id, { readyBinding: binding });
      if (binding && origin === "chosen" && !document.pending && !runtime(id).busy && (!document.provider || !sameProviderBinding(binding, document.provider))) {
        save({ ...state.layout, documents: state.layout.documents.map((entry) => entry.id === id ? { ...entry, provider: binding } : entry) });
      }
    },
    selectWorkspace(id, workspaceId) {
      const document = state.layout.documents.find((entry) => entry.id === id);
      const workspace = state.boot.workspaces.find((entry) => entry.id === workspaceId);
      if (!workspace || !document || document.target.kind !== "draft" || document.pending || runtime(id).busy) return;
      if (document.group || document.direct) { setRuntime(id, { error: "A chat chooses where its bots work, not the workspace it was started from." }); return; }
      const role = effectiveRole(state.boot.personalization, workspaceId);
      if (!role) { setRuntime(id, { error: "Choose a workspace role before sending." }); return; }
      setRuntime(id, { readyBinding: null });
      // A checkout belongs to one workspace, so switching workspace returns the draft to the new one's primary checkout.
      save({ ...state.layout, focusedWorkspaceId: workspaceId, documents: state.layout.documents.map((entry) => {
        if (entry.id !== id) return entry;
        const { checkoutId: _previousCheckout, ...rest } = entry;
        return { ...rest, workspaceId, role };
      }) });
    },
    selectCheckout(id, checkoutId) {
      const document = state.layout.documents.find((entry) => entry.id === id);
      const workspace = document && state.boot.workspaces.find((entry) => entry.id === document.workspaceId);
      if (!document || !workspace || document.target.kind !== "draft" || document.pending || runtime(id).busy) return;
      if (checkoutId && !workspace.checkouts?.some((entry) => entry.checkoutId === checkoutId)) { setRuntime(id, { error: "That checkout is no longer available." }); return; }
      if ((document.checkoutId ?? null) === checkoutId) return;
      setRuntime(id, { readyBinding: null, error: null });
      save({ ...state.layout, documents: state.layout.documents.map((entry) => {
        if (entry.id !== id) return entry;
        const { checkoutId: _previousCheckout, ...rest } = entry;
        return checkoutId ? { ...rest, checkoutId } : rest;
      }) });
    },
    setAdditionalDirectories(id, directories) {
      const document = state.layout.documents.find((entry) => entry.id === id);
      const workspace = document && state.boot.workspaces.find((entry) => entry.id === document.workspaceId);
      if (!document || !workspace || document.target.kind !== "draft" || document.pending || runtime(id).busy) return;
      const normalized = normalizeAdditionalDirectories(directories, workspace.workspace.path);
      save({ ...state.layout, documents: state.layout.documents.map((entry) => {
        if (entry.id !== id) return entry;
        const { additionalDirectories: _previous, ...rest } = entry;
        return normalized.length ? { ...rest, additionalDirectories: normalized, updatedAt: deps.now() } : { ...rest, updatedAt: deps.now() };
      }) });
    },
    setPinned(conversationId, pinned) {
      const pins = state.layout.pinnedThreadIds;
      if (pins.includes(conversationId) === pinned) return;
      save({ ...state.layout, pinnedThreadIds: pinned ? [...pins, conversationId] : pins.filter((id) => id !== conversationId) });
      const title = state.summaries.find((entry) => entry.conversation.id === conversationId)?.conversation.title ?? "thread";
      appSidebarUndoStack.record({
        kind: "pin",
        label: pinned ? `Pinned "${title}"` : `Unpinned "${title}"`,
        undo: () => {
          store.setPinned(conversationId, !pinned);
        }
      });
    },
    togglePin(conversationId) { store.setPinned(conversationId, !state.layout.pinnedThreadIds.includes(conversationId)); },
    ...createThreadReferences(internal),
    ...submission
  };
  return store;
}
