import type { InboxBridge } from "@shared/ipc/types/inboxGateway.types";
import type { ComputerInbox } from "@shared/types/inbox/computers.types";
import type { InboxSnapshot } from "@shared/types/inbox/inbox.types";
import type { InboxStoreDeps } from "@/components/app/types/inbox.types";

export const inboxClient: InboxBridge = {
  list: () => window.nora.inbox.list(),
  execute: (command) => window.nora.inbox.execute(command),
  onChanged: (listener) => window.nora.inbox.onChanged(listener),
  onOpen: (listener) => window.nora.inbox.onOpen(listener),
  listComputers: () => window.nora.inbox.listComputers(),
  executeOnComputer: (runtimeId, command) => window.nora.inbox.executeOnComputer(runtimeId, command),
  onComputersChanged: (listener) => window.nora.inbox.onComputersChanged(listener)
};

/** One other computer's inbox, in the shape the window's inbox store follows its own by. */
export function createComputerInboxClient(bridge: Pick<InboxBridge, "listComputers" | "executeOnComputer" | "onComputersChanged">, runtimeId: string): InboxStoreDeps["client"] {
  let last: InboxSnapshot = { items: [] };
  const own = (inboxes: readonly ComputerInbox[]): InboxSnapshot => {
    const items = inboxes.find((inbox) => inbox.runtimeId === runtimeId)?.items ?? [];
    // A push covers every computer; keeping an unchanged inbox the same object spares its views a render.
    if (JSON.stringify(items) !== JSON.stringify(last.items)) last = { items };
    return last;
  };
  return {
    list: async () => own(await bridge.listComputers()),
    execute: async (command) => own(await bridge.executeOnComputer(runtimeId, command)),
    onChanged: (listener) => bridge.onComputersChanged((inboxes) => {
      const before = last;
      const next = own(inboxes);
      if (next !== before) listener(next);
    })
  };
}
