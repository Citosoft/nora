import { createSetupCore } from "../../src/server-setup/core";
import type { Clock } from "../../src/types/provisioning.types";
import type { SetupCore, SetupDirectory, SetupHandle, SetupRecord } from "../../src/types/serverSetup.types";

/** The real rules over memory, one core per setup as each durable object has. */
export class FakeSetups implements SetupDirectory {
  readonly records = new Map<string, SetupRecord>();
  /** Runs while a claimed server is being registered, for what may happen meanwhile. */
  beforeClaimCheck: () => Promise<void> = async () => undefined;

  constructor(private readonly clock: Clock) {}

  core(setupId: string): SetupCore {
    return createSetupCore({ clock: this.clock, storage: {
      read: () => this.records.get(setupId) ?? null,
      write: (record) => { this.records.set(setupId, record); }
    } });
  }

  open(setupId: string): SetupHandle {
    const core = this.core(setupId);
    return {
      start: async (setup) => core.start(setup),
      view: async (ownerId) => core.view(ownerId),
      cancel: async (ownerId) => core.cancel(ownerId),
      claim: async (codeHash, server) => core.claim(codeHash, server),
      isClaimedBy: async (installationId) => { await this.beforeClaimCheck(); return core.isClaimedBy(installationId); },
      report: async (codeHash, report) => core.report(codeHash, report)
    };
  }
}
