import type { ExternalCandidate, ExtraSignals } from "@main/types/focus/home.types";
import type { CollectSignalsDeps, ForgeSignals } from "@main/types/focus/sources.types";
import type { ForgeCredentials } from "@shared/types/integrations.types";
import { collectConnectorSignals } from "./connectorSignals";
import { collectForgeSignals } from "./forgeSignals";
import { collectGitDirtySignals } from "./gitDirty";
import { collectObsidianNoteSignals } from "./obsidianNotes";
import { withTimeout } from "./withTimeout";

const NO_FORGE_SIGNALS: ForgeSignals = { candidates: [], unread: [] };

export function createExtraSignalCollector(deps: CollectSignalsDeps): (credentials: ForgeCredentials) => Promise<ExtraSignals> {
  return async (credentials) => {
    const workspaces = deps.workspaces();
    const { obsidian } = deps;
    const none: ExternalCandidate[] = [];
    const [git, connectors, notes, forge] = await Promise.all([
      withTimeout(collectGitDirtySignals(workspaces, { ...deps.git, now: deps.now }), none),
      withTimeout(collectConnectorSignals(workspaces, { connectors: deps.connectors }), none),
      obsidian ? withTimeout(collectObsidianNoteSignals(workspaces, { obsidian, now: deps.now }), none) : none,
      // Times out per repository instead, so a slow one is reported rather than dropping the rest.
      deps.forge ? collectForgeSignals(workspaces, deps.forge, credentials) : NO_FORGE_SIGNALS
    ]);
    return { candidates: [...git, ...connectors, ...forge.candidates, ...notes], unreadRepositories: forge.unread };
  };
}
