import { createInboxLedgerStore } from "./ledgerStore";
import { createInboxService } from "./service";
import type { InboxService } from "@main/types/inbox/inbox.types";
import type { StoredInboxDeps } from "@main/types/inbox/inboxRuntime.types";

/** The inbox with its saved marks and real clock, for any host. */
export function createStoredInbox({ stateDirectory, projectIds, listWorkflowRuns, ...deps }: StoredInboxDeps): InboxService {
  return createInboxService({
    ...deps,
    ledger: createInboxLedgerStore(stateDirectory),
    listWorkflowRuns: async () => (await Promise.all(projectIds().map((projectId) => listWorkflowRuns(projectId)
      // A project whose workflow state cannot be read (for example over SSH) simply has no workflow items.
      .catch(() => [])))).flat(),
    now: () => new Date().toISOString(),
    setTimeout(callback, delayMs) { const timer = setTimeout(callback, delayMs); return { cancel: () => clearTimeout(timer) }; }
  });
}
