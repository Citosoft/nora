import type { RemoteAccessHostOptions } from "@main/types/remote-access/host.types";
import type { RemoteAccessView } from "@shared/types/remote-access/remoteAccess.types";
import type { ServerLink, ServerOffer, ServerDescription } from "@shared/types/remote-access/serverLink.types";

export type ServerRemoteAccessOptions = Omit<RemoteAccessHostOptions, "environment" | "issuer" | "control" | "session" | "onChanged">;

/** Remote access for a computer nobody signs in on: it belongs to whoever linked it. */
export interface ServerRemoteAccess {
  /** Connects if this server is linked; never throws. */
  start(): Promise<void>;
  /** Null until the server is linked. */
  view(): RemoteAccessView | null;
  /** Refuses while the server belongs to someone. */
  offer(): Promise<ServerOffer>;
  /** Which server this is, linked or not. */
  describe(): Promise<ServerDescription>;
  link(link: ServerLink): Promise<void>;
  /** Forgets the owner and credential here. The account's own list is changed from a signed-in device. */
  unlink(): Promise<void>;
  shutdown(): Promise<void>;
}
