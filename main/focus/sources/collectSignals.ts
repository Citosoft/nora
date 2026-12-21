import type { ExternalCandidate } from "@main/types/focus/home.types";
import type { CollectSignalsDeps } from "@main/types/focus/sources.types";
import { collectConnectorSignals } from "./connectorSignals";
import { collectForgeSignals } from "./forgeSignals";
import { collectGitDirtySignals } from "./gitDirty";
import { collectObsidianNoteSignals } from "./obsidianNotes";

const COLLECTION_TIMEOUT_MS = 5000;

function withTimeout<T>(promise: Promise<T>, fallback: T): Promise<T> {
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(fallback), COLLECTION_TIMEOUT_MS);
    promise.then(
      (value) => { clearTimeout(timer); resolve(value); },
      () => { clearTimeout(timer); resolve(fallback); }
    );
  });
}

export function createExtraSignalCollector(deps: CollectSignalsDeps): () => Promise<ExternalCandidate[]> {
  return async () => {
    const workspaces = deps.workspaces();
    const tasks: Array<Promise<ExternalCandidate[]>> = [
      withTimeout(collectGitDirtySignals(workspaces, { ...deps.git, now: deps.now }), []),
      withTimeout(collectConnectorSignals(workspaces, { connectors: deps.connectors }), [])
    ];
    if (deps.forge) {
      tasks.push(withTimeout(collectForgeSignals(workspaces, deps.forge), []));
    }
    if (deps.obsidian) {
      tasks.push(withTimeout(collectObsidianNoteSignals(workspaces, { obsidian: deps.obsidian, now: deps.now }), []));
    }
    const settled = await Promise.all(tasks);
    return settled.flat();
  };
}
