import type { RemoteEndpoint } from "@main/types/remote-runtimes/endpoint.types";
import type { RemoteRuntimesIpcDeps } from "@main/types/remote-runtimes/service.types";
import type { ComputerSoftwareReply } from "@shared/types/software-updates/software.types";
import type { SoftwareUpdates } from "./service.types";

type Invocation = Parameters<RemoteRuntimesIpcDeps["isAllowedSender"]>[0];

export interface SoftwareIpcDeps extends Pick<RemoteRuntimesIpcDeps, "isAllowedSender"> {
  ipc: { handle(channel: string, handler: (event: Invocation, input: unknown) => Promise<ComputerSoftwareReply>): void };
  local: Pick<SoftwareUpdates, "handle">;
  /** Another computer on the account; null when it is not listed. */
  remote(runtimeId: string): Pick<RemoteEndpoint, "software"> | null;
}
