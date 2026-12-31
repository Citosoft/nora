import type { ReadConversationResult } from "@shared/ipc/types/conversationGateway.types";
import type { ConversationEvent } from "@shared/types/conversation/contracts.types";
import type { RuntimeCapability, RuntimeInfo } from "@shared/types/remote-access/runtimeApi.types";
import type { ConversationWatcher } from "@main/types/execution/endpoint.types";
import type { RemoteEndpoint, RemoteEndpointOptions } from "@main/types/remote-runtimes/endpoint.types";
import { ExecutionCommandError } from "@main/execution/errors";
import { LOCAL_ENVIRONMENT_ID } from "@shared/conversations/environment";
import { capabilityGate } from "@shared/remote-access/client/runtimeCompatibility";
import { terminalsRequestSchema } from "@shared/remote-access/workbench";
import { createEventBuffer } from "./eventBuffer";
import { bootFromHost, commandToHost, readToHost, resultFromHost } from "./environment";
import { describeMismatch, toExecutionError } from "./failures";

function resultCursor(result: ReadConversationResult): number {
  switch (result.kind) {
    case "header": return result.header?.cursor ?? 0;
    case "history": return result.page.cursor;
    case "events": return result.page.nextCursor;
    default: return 0;
  }
}

/** Another computer's threads, presented exactly like this computer's own under that computer's ID. */
export function createRemoteEndpoint({ name, session, onBotsChanged }: RemoteEndpointOptions): RemoteEndpoint {
  const { runtimeId, client } = session;
  const buffer = createEventBuffer();
  const watchers = new Set<ConversationWatcher>();
  /** The newest cursor a view may have seen, which a read can learn before the stream delivers it. */
  let known = 0;
  let info: RuntimeInfo | null = null;
  let disposed = false;

  const observe = (cursor: number): void => { known = Math.max(known, cursor); };
  const notify = (event: ConversationEvent): void => {
    for (const watcher of [...watchers]) {
      if (!watcher.conversationId || watcher.conversationId === event.conversationId) watcher.onChange({ cursor: event.cursor, item: event.payload.kind === "item" });
    }
  };
  const stopEvents = session.onEvents((events) => {
    buffer.push(events);
    observe(buffer.cursor());
    events.forEach(notify);
  });
  /** A new connection streams only from the cursor it opened at, so anything missed before that must be read. */
  const connectionChanged = (): void => {
    const loaded = session.getSnapshot().info;
    if (loaded.status !== "ready" || loaded.refreshing || loaded.value === info) return;
    info = loaded.value;
    buffer.restart(info.cursor);
    observe(info.cursor);
    for (const watcher of [...watchers]) watcher.onChange({ cursor: known, item: false });
  };
  const stopSnapshots = session.subscribe(connectionChanged);
  connectionChanged();

  const request = async <T>(work: () => Promise<T>): Promise<T> => {
    if (disposed) throw new ExecutionCommandError("environment", `${name()} is no longer connected.`);
    const mismatch = info && describeMismatch(name(), info);
    if (mismatch) throw new ExecutionCommandError("unavailable", mismatch);
    try { return await work(); } catch (error) { throw toExecutionError(name(), error); }
  };

  const requireCapability = (capability: RuntimeCapability, purpose: string): void => {
    if (!info) throw new ExecutionCommandError("unavailable", `${name()} is not connected yet. Try again shortly.`);
    if (!capabilityGate(info, capability).enabled) throw new ExecutionCommandError("unavailable", `Update Nora on ${name()} to ${purpose}.`);
  };
  return {
    environmentId: runtimeId,
    local: null,
    boot: () => request(async () => {
      const boot = bootFromHost(runtimeId, await client.threadHost());
      observe(boot.cursor);
      return boot;
    }),
    workspaces: (input) => request(() => { requireCapability("workspaces.add", "add workspaces to it from here"); return client.workspaces(input); }),
    workbench: (input) => request(() => {
      if (terminalsRequestSchema.safeParse(input).success) requireCapability("workspace.terminals", "use its terminals from here");
      else requireCapability("workspace.files", "use its files from here");
      return client.workbench(input);
    }),
    botDefinitions: (input) => request(async () => {
      requireCapability("bots.definitions", "create and change its bots from here");
      const response = await client.botDefinitions(input);
      onBotsChanged?.();
      return response;
    }),
    setBotAllowance: (input) => request(() => { requireCapability("bots.allowance", "limit its bots"); return client.botAllowance(input); }),
    routines: (input) => request(() => { requireCapability("routines.manage", "manage its routines from here"); return client.computerRoutines(input); }),
    software: (input) => request(() => { requireCapability("software.update", "manage its updates from here"); return client.software(input); }),
    agentAccounts: (input) => request(() => { requireCapability("agents.sign-in", "sign in its agents from here"); return client.agentAccounts(input); }),
    execute: (command) => request(async () => {
      const receipt = await client.executeThread({ schemaVersion: 1, environmentId: LOCAL_ENVIRONMENT_ID, command: commandToHost(runtimeId, command) });
      observe(receipt.cursor);
      return receipt;
    }),
    read: (input) => request(async () => {
      // While the stream is behind something a view has already seen, an empty answer would make the view skip updates.
      const page = input.kind === "events" && buffer.cursor() >= known ? buffer.page(input) : null;
      const result = page ? { kind: "events" as const, page } : await client.readThread(readToHost(runtimeId, input));
      observe(resultCursor(result));
      return resultFromHost(runtimeId, result);
    }),
    cursor: () => known,
    watch(watcher) {
      watchers.add(watcher);
      return () => { watchers.delete(watcher); };
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      stopEvents(); stopSnapshots();
      const closing = [...watchers];
      watchers.clear();
      for (const watcher of closing) watcher.onClosed();
    }
  };
}
