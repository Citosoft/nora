import type { Clone, RemoteWorkspaces, RemoteWorkspacesDeps } from "@main/types/remote-access/workspaces.types";
import { RuntimeFailure } from "../http/failure";
import { browseFolders, resolveFolder } from "./browseFolders";

/** Finished clones stay answerable for a client that lost its connection meanwhile. */
const REMEMBERED_CLONES = 16;

export function createRemoteWorkspaces({ addFolder, clone, homeDirectory, nextId }: RemoteWorkspacesDeps): RemoteWorkspaces {
  const clones = new Map<string, Clone>();
  const answer = (cloneId: string) => {
    const known = clones.get(cloneId);
    if (!known) throw new RuntimeFailure("not-found", "This clone is no longer known here. It may have stopped when Nora restarted.");
    return { kind: "clone" as const, cloneId, state: known.state };
  };
  const start = async (repository: string, parentPath: string) => {
    const parentDirectory = await resolveFolder(parentPath, homeDirectory);
    if ([...clones.values()].some(({ state }) => state.status === "running")) throw new RuntimeFailure("conflict", "Another repository is already being cloned on this computer.");
    const cloneId = nextId();
    const controller = new AbortController();
    const entry: Clone = { state: { status: "running", detail: "Starting…" }, controller };
    clones.set(cloneId, entry);
    for (const old of [...clones.keys()].slice(0, -REMEMBERED_CLONES)) clones.delete(old);
    clone({ repository, parentDirectory, signal: controller.signal, onProgress: (detail) => { entry.state = { status: "running", detail }; } })
      .then(addFolder)
      .then((workspaceId) => { entry.state = { status: "done", workspaceId }; },
        (error: unknown) => { entry.state = { status: "failed", message: error instanceof Error && error.message ? error.message : "The repository could not be cloned." }; });
    return answer(cloneId);
  };
  return {
    async handle(request) {
      switch (request.kind) {
        case "browse": return { kind: "folders", listing: await browseFolders(request.path, homeDirectory) };
        case "add": return { kind: "added", workspaceId: await addFolder(await resolveFolder(request.path, homeDirectory)) };
        case "clone": return start(request.repository, request.parentPath);
        case "clone-status": return answer(request.cloneId);
        case "cancel-clone": { const reply = answer(request.cloneId); clones.get(request.cloneId)?.controller.abort(); return reply; }
      }
    },
    close() { for (const { controller } of clones.values()) controller.abort(); }
  };
}
