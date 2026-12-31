import type { RemoteRuntimesOptions, RuntimeSessionOptions } from "@main/types/remote-runtimes/service.types";
import { createRealtimeConnection } from "@shared/remote-access/client/realtimeConnection";
import { createRuntimeClient } from "@shared/remote-access/client/runtimeClient";
import { createRuntimeSession } from "@shared/remote-access/client/runtimeSession";
import { REQUEST_TIMEOUTS } from "@shared/remote-access/client/timeouts";
import { scheduleTimer } from "@shared/remote-access/client/webSocketFactory";

/** Opens the same kind of connection phones use, with Node's transport. */
export function createRuntimeConnector(options: RuntimeSessionOptions): RemoteRuntimesOptions["connect"] {
  return ({ installationId, hostname }, getToken) => createRuntimeSession({
    runtimeId: installationId, hostname, schedule: scheduleTimer, now: () => new Date(), onConnected() {},
    client: createRuntimeClient({ hostname, getToken, fetch: options.fetch, timeoutMs: REQUEST_TIMEOUTS.runtimeMs,
      commandTimeoutMs: REQUEST_TIMEOUTS.commandMs, clientLabel: options.clientLabel }),
    createConnection: (deps, listener) => createRealtimeConnection({ ...deps, schedule: scheduleTimer, now: Date.now, random: Math.random,
      createSocket: (url, handlers) => options.openSocket(url, hostname, handlers) }, listener)
  });
}
