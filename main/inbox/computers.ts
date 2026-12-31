import type { ComputerInboxFeed } from "@main/types/inbox/inbox.types";
import type { RemoteRuntimesService } from "@main/types/remote-runtimes/service.types";

/** The other computers' inboxes with each computer's name and whether it can be answered now. */
export function createComputerInboxFeed(service: Pick<RemoteRuntimesService, "view" | "inboxes" | "onInboxesChanged">): ComputerInboxFeed {
  return {
    snapshot() {
      const runtimes = new Map(service.view().runtimes.map((runtime) => [runtime.runtimeId, runtime]));
      return service.inboxes().flatMap((inbox) => {
        const runtime = runtimes.get(inbox.runtimeId);
        return runtime ? [{ ...inbox, name: runtime.name, online: runtime.connection.status === "online" }] : [];
      });
    },
    subscribe: service.onInboxesChanged
  };
}
