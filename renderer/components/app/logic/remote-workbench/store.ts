import { readIpcErrorMessage } from "@/components/app/logic/ipcErrorMessage";
import type { GitAction, RemoteBench, RemoteDiffDocument, RemoteDocument, RemoteFileDocument, RemoteReading, RemoteWorkbench, RemoteWorkbenchDeps } from "@/components/app/types/remoteWorkbench.types";
import type { FilesRequest, WorkbenchRequest, WorkbenchResponse } from "@shared/types/remote-access/workbench.types";
import { documentId, isEdited, withContent, withoutDocument } from "./documents";

const unread = <T>(): RemoteReading<T> => ({ value: null, loading: false, error: null });
const EMPTY: RemoteBench = { tool: null, checkoutPath: null, tree: unread(), changes: unread(), commit: null, gitAction: null, gitError: null,
  documents: [], activeDocumentId: null, terminals: unread(), activeTerminalId: null };
/** The size a terminal starts at, until it is on screen and measured. */
const TERMINAL_SIZE = { columns: 120, rows: 36 };

/** The files, Git state and terminals of one other computer's workspaces, each workspace on its own. */
export function createRemoteWorkbench({ request, releaseTerminal }: RemoteWorkbenchDeps): RemoteWorkbench {
  const benches = new Map<string, RemoteBench>();
  const listeners = new Set<() => void>();
  /** The newest read of each kind; an older one finishing late is ignored. */
  const reads = new Map<string, symbol>();

  const get = (workspaceId: string): RemoteBench => benches.get(workspaceId) ?? EMPTY;
  const update = (workspaceId: string, change: Partial<RemoteBench>): void => {
    benches.set(workspaceId, { ...get(workspaceId), ...change });
    for (const listener of [...listeners]) listener();
  };
  const at = (workspaceId: string) => ({ workspaceId, checkoutPath: get(workspaceId).checkoutPath });
  const ask = async <Kind extends WorkbenchResponse["kind"]>(input: WorkbenchRequest, kind: Kind): Promise<Extract<WorkbenchResponse, { kind: Kind }>> => {
    const response = await request(input);
    if (!isKind(response, kind)) throw new Error("That computer gave an answer Nora does not know. Update Nora on both.");
    return response;
  };
  const message = (cause: unknown): string => readIpcErrorMessage(cause, "That could not be done on that computer.");

  const read = async <Key extends "tree" | "changes" | "terminals">(workspaceId: string, key: Key, load: () => Promise<RemoteBench[Key]["value"]>): Promise<void> => {
    const slot = `${key}:${workspaceId}`;
    const token = Symbol(slot);
    reads.set(slot, token);
    const settle = (reading: Partial<RemoteReading<unknown>>): void => {
      if (reads.get(slot) === token) update(workspaceId, { [key]: { ...get(workspaceId)[key], ...reading, loading: false } });
    };
    update(workspaceId, { [key]: { ...get(workspaceId)[key], loading: true } });
    try { settle({ value: await load(), error: null }); } catch (cause) { settle({ error: message(cause) }); }
  };
  const refreshTree = (workspaceId: string): Promise<void> => read(workspaceId, "tree", async () => {
    const { paths, directories, truncated } = await ask({ kind: "files", ...at(workspaceId) }, "files");
    return { paths, directories, truncated };
  });
  const refreshChanges = (workspaceId: string): Promise<void> => read(workspaceId, "changes", async () => (await ask({ kind: "changes", ...at(workspaceId) }, "changes")).changes);
  const refreshTerminals = async (workspaceId: string): Promise<void> => {
    await read(workspaceId, "terminals", async () => (await ask({ kind: "terminals", workspaceId }, "terminals")).terminals);
    keepTerminalSelection(workspaceId);
  };
  const keepTerminalSelection = (workspaceId: string): void => {
    const { terminals, activeTerminalId } = get(workspaceId);
    const open = terminals.value ?? [];
    if (!open.some((terminal) => terminal.id === activeTerminalId)) {
      const next = open.at(-1)?.id ?? null;
      if (next !== activeTerminalId) update(workspaceId, { activeTerminalId: next });
    }
  };

  const patch = <Doc extends RemoteDocument>(workspaceId: string, id: string, kind: Doc["kind"], change: (document: Doc) => Doc): void => {
    update(workspaceId, { documents: get(workspaceId).documents.map((document) => document.id === id && isDocument<Doc>(document, kind) ? change(document) : document) });
  };
  const patchFile = (workspaceId: string, id: string, change: (document: RemoteFileDocument) => RemoteFileDocument): void => patch(workspaceId, id, "file", change);
  const patchDiff = (workspaceId: string, id: string, change: (document: RemoteDiffDocument) => RemoteDiffDocument): void => patch(workspaceId, id, "diff", change);
  const find = (workspaceId: string, id: string | null): RemoteDocument | undefined => get(workspaceId).documents.find((document) => document.id === id);

  const readDocument = async (workspaceId: string, id: string): Promise<void> => {
    const document = find(workspaceId, id);
    if (!document) return;
    const { checkoutPath, path } = document;
    const slot = `document:${workspaceId}:${id}`;
    const token = Symbol(slot);
    reads.set(slot, token);
    const current = (): boolean => reads.get(slot) === token;
    try {
      if (document.kind === "file") {
        const { content } = await ask({ kind: "read-file", workspaceId, checkoutPath, path }, "file");
        // A save that started meanwhile knows the file better.
        if (current()) patchFile(workspaceId, id, (open) => open.saving ? open : withContent(open, content));
      } else {
        const { diff } = await ask({ kind: "diff", workspaceId, checkoutPath, path, commit: document.commit }, "diff");
        if (current()) patchDiff(workspaceId, id, (open) => ({ ...open, diff, error: null }));
      }
    } catch (cause) {
      const error = message(cause);
      if (!current()) return;
      patchFile(workspaceId, id, (open) => ({ ...open, error }));
      patchDiff(workspaceId, id, (open) => ({ ...open, error }));
    }
  };
  const show = (workspaceId: string, document: RemoteDocument): void => {
    const { documents } = get(workspaceId);
    const known = documents.some((open) => open.id === document.id);
    update(workspaceId, { tool: "files", activeDocumentId: document.id,
      documents: !known ? [...documents, document] : documents.map((open) => open.id === document.id && open.kind === "diff" && document.kind === "diff" ? { ...open, file: document.file } : open) });
    void readDocument(workspaceId, document.id);
  };
  const openFile = (workspaceId: string, path: string): void => {
    const { checkoutPath } = get(workspaceId);
    show(workspaceId, { kind: "file", id: documentId("file", checkoutPath, path), checkoutPath, path, content: null, draft: "", saving: false, error: null });
  };

  const changeFiles = async (workspaceId: string, input: FilesRequest, kind: "done" | "saved" = "done"): Promise<void> => {
    try { await ask(input, kind); } catch (cause) { throw new Error(message(cause)); }
    void refreshTree(workspaceId);
    void refreshChanges(workspaceId);
  };
  const git = async (workspaceId: string, action: GitAction, input: FilesRequest): Promise<boolean> => {
    if (get(workspaceId).gitAction) return false;
    update(workspaceId, { gitAction: action, gitError: null });
    try { await ask(input, "done"); return true; }
    catch (cause) { update(workspaceId, { gitError: message(cause) }); return false; }
    finally {
      update(workspaceId, { gitAction: null });
      // Even a failed pull can have changed files.
      void refreshChanges(workspaceId);
      if (action !== "push") void refreshDocument(workspaceId);
      if (action !== "commit" && action !== "push") void refreshTree(workspaceId);
    }
  };
  const refreshDocument = async (workspaceId: string): Promise<void> => {
    const { activeDocumentId } = get(workspaceId);
    const document = find(workspaceId, activeDocumentId);
    // What a commit changed never changes again.
    if (document && !isEdited(document) && !(document.kind === "diff" && document.commit && document.diff !== null)) await readDocument(workspaceId, document.id);
  };

  return {
    snapshot: get,
    subscribe(listener) { listeners.add(listener); return () => { listeners.delete(listener); }; },
    showTool(workspaceId, tool) { if (get(workspaceId).tool !== tool) update(workspaceId, { tool }); },
    follow(workspaceId, checkoutPath) {
      if (get(workspaceId).checkoutPath === checkoutPath) return;
      // An answer about the last checkout must not be shown as this one's.
      reads.delete(`tree:${workspaceId}`);
      reads.delete(`changes:${workspaceId}`);
      const followed = get(workspaceId);
      update(workspaceId, { checkoutPath, tree: unread(), changes: unread(), commit: null, gitError: null });
      if (followed.tree.value || followed.tree.loading) void refreshTree(workspaceId);
      if (followed.changes.value || followed.changes.loading) void refreshChanges(workspaceId);
    },
    refreshTree, refreshChanges, refreshTerminals, refreshDocument, openFile,
    async search(workspaceId, query, caseSensitive) {
      return (await ask({ kind: "search-files", ...at(workspaceId), query, caseSensitive }, "search-results")).results;
    },
    openDiff(workspaceId, file) {
      const { checkoutPath, commit } = get(workspaceId);
      const hash = commit?.entry.hash ?? null;
      show(workspaceId, { kind: "diff", id: documentId("diff", checkoutPath, file.path, hash), checkoutPath, path: file.path, commit: hash, file, diff: null, error: null });
    },
    selectDocument(workspaceId, id) { update(workspaceId, { activeDocumentId: id }); void refreshDocument(workspaceId); },
    closeDocument(workspaceId, id) { update(workspaceId, withoutDocument(get(workspaceId), id)); },
    editFile(workspaceId, id, draft) { patchFile(workspaceId, id, (document) => ({ ...document, draft })); },
    async saveFile(workspaceId, id, draft) {
      const document = find(workspaceId, id);
      if (document?.kind !== "file" || document.content?.kind !== "text" || document.saving) return;
      const { checkoutPath, path, content: { version } } = document;
      patchFile(workspaceId, id, (open) => ({ ...open, draft, saving: true, error: null }));
      try {
        const saved = await ask({ kind: "write-file", workspaceId, checkoutPath, path, text: draft, version }, "saved");
        patchFile(workspaceId, id, (open) => ({ ...open, saving: false, content: { kind: "text", text: draft, version: saved.version } }));
        void refreshChanges(workspaceId);
      } catch (cause) { patchFile(workspaceId, id, (open) => ({ ...open, saving: false, error: message(cause) })); }
    },
    async reloadFile(workspaceId, id) {
      patchFile(workspaceId, id, (document) => ({ ...document, content: null, draft: "", error: null }));
      await readDocument(workspaceId, id);
    },
    async createFile(workspaceId, path) {
      await changeFiles(workspaceId, { kind: "write-file", ...at(workspaceId), path, text: "", version: null }, "saved");
      openFile(workspaceId, path);
    },
    createDirectory: (workspaceId, path) => changeFiles(workspaceId, { kind: "create-directory", ...at(workspaceId), path }),
    async renameFile(workspaceId, from, to) {
      const { checkoutPath } = get(workspaceId);
      await changeFiles(workspaceId, { kind: "move-file", workspaceId, checkoutPath, path: from, toPath: to });
      const id = documentId("file", checkoutPath, from);
      const renamed = documentId("file", checkoutPath, to);
      const bench = get(workspaceId);
      update(workspaceId, { documents: bench.documents.map((document) => document.id === id ? { ...document, id: renamed, path: to } : document),
        activeDocumentId: bench.activeDocumentId === id ? renamed : bench.activeDocumentId });
    },
    async deleteFile(workspaceId, path) {
      const { checkoutPath } = get(workspaceId);
      await changeFiles(workspaceId, { kind: "delete-file", workspaceId, checkoutPath, path });
      update(workspaceId, withoutDocument(get(workspaceId), documentId("file", checkoutPath, path)));
    },
    async inspectCommit(workspaceId, entry) {
      update(workspaceId, { commit: entry && { entry, files: null }, gitError: null });
      if (!entry) return;
      const shown = (): boolean => get(workspaceId).commit?.entry.hash === entry.hash;
      try {
        const { files } = await ask({ kind: "commit-files", ...at(workspaceId), commit: entry.hash }, "commit-files");
        if (shown()) update(workspaceId, { commit: { entry, files } });
      } catch (cause) { if (shown()) update(workspaceId, { commit: null, gitError: message(cause) }); }
    },
    commitChanges: (workspaceId, text, paths) => git(workspaceId, "commit", { kind: "commit", ...at(workspaceId), message: text, paths }),
    push: (workspaceId) => git(workspaceId, "push", { kind: "push", ...at(workspaceId) }),
    pull: (workspaceId) => git(workspaceId, "pull", { kind: "pull", ...at(workspaceId) }),
    discard: (workspaceId, path) => git(workspaceId, "discard", { kind: "discard", ...at(workspaceId), path }),
    switchBranch: (workspaceId, branch) => git(workspaceId, "switch-branch", { kind: "switch-branch", ...at(workspaceId), branch }),
    async openTerminal(workspaceId) {
      update(workspaceId, { tool: "terminals" });
      try {
        const { terminal } = await ask({ kind: "open-terminal", ...at(workspaceId), ...TERMINAL_SIZE }, "terminal");
        // A list asked for before it was opened would leave it out.
        reads.delete(`terminals:${workspaceId}`);
        const open = get(workspaceId).terminals.value ?? [];
        update(workspaceId, { terminals: { value: [...open.filter((entry) => entry.id !== terminal.id), terminal], loading: false, error: null }, activeTerminalId: terminal.id });
      } catch (cause) { update(workspaceId, { terminals: { ...get(workspaceId).terminals, error: message(cause) } }); }
    },
    selectTerminal(workspaceId, terminalId) { update(workspaceId, { tool: "terminals", activeTerminalId: terminalId }); },
    async closeTerminal(workspaceId, terminalId) {
      releaseTerminal(terminalId);
      await read(workspaceId, "terminals", async () => (await ask({ kind: "close-terminal", workspaceId, terminalId }, "terminals")).terminals);
      keepTerminalSelection(workspaceId);
    }
  };
}

function isKind<Kind extends WorkbenchResponse["kind"]>(response: WorkbenchResponse, kind: Kind): response is Extract<WorkbenchResponse, { kind: Kind }> {
  return response.kind === kind;
}
function isDocument<Doc extends RemoteDocument>(document: RemoteDocument, kind: Doc["kind"]): document is Doc {
  return document.kind === kind;
}
