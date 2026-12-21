import type { OrgUsageRuntime, OrgUsageRuntimeOptions } from "@main/types/org-server/usage.types";
import { createOrgUsageCollector } from "./collector";
import { createUsageOutboxStore } from "./outbox";

const warn = (what: string) => (error: unknown): void => console.warn(`${what}:`, error instanceof Error ? error.message : "unknown error");

/** Composes org usage collection: the on-disk queue, the collector and its subscription to the execution host. */
export function startOrgUsage(options: OrgUsageRuntimeOptions): OrgUsageRuntime {
  const collector = createOrgUsageCollector({
    organizations: options.organizations,
    conversation: (id) => options.host.header(id)?.conversation ?? null,
    store: createUsageOutboxStore(options.stateDirectory, warn("Queued AI usage records could not be read")),
    now: Date.now,
    onError: warn("AI usage records")
  });
  // Subscribe before loading so no turn finishing during the load is missed; queued records merge in afterwards.
  const unsubscribe = options.host.subscribe({ after: options.host.eventCursor(), onEvent: collector.onEvent, onError: warn("AI usage records") });
  void collector.start().catch(warn("AI usage records"));
  return {
    onOrganizationsChanged: collector.onOrganizationsChanged,
    async dispose() {
      unsubscribe();
      await collector.dispose();
    }
  };
}
