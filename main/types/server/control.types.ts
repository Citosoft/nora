import type { z } from "zod";
import type { controlRequestSchema } from "@main/server/controlContract";
import type { RemoteAccessStatus } from "@shared/types/remote-access/remoteAccess.types";
import type { ServerDescription, ServerOffer } from "@shared/types/remote-access/serverLink.types";

/** A command sent to the running server by `nora-runtime` on the same machine. */
export type ControlRequest = z.infer<typeof controlRequestSchema>;
export interface ServerStatus {
  version: string;
  directory: string;
  name: string | null;
  linked: boolean;
  /** How the connection to the account's devices is doing; null until linked. */
  connection: RemoteAccessStatus | null;
  workspaces: { name: string; path: string }[];
  agents: string[];
}
export interface ControlResults {
  status: ServerStatus;
  identity: ServerDescription;
  offer: ServerOffer;
  link: null;
  unlink: null;
  "add-project": { name: string; path: string };
}
export type ControlHandlers = { [Kind in ControlRequest["kind"]]: (request: Extract<ControlRequest, { kind: Kind }>) => Promise<ControlResults[Kind]> };
export interface ControlServer { close(): Promise<void> }
