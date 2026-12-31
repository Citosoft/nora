import type { AccountRuntime } from "@main/types/account/runtime.types";
import type { InboxService } from "@main/types/inbox/inbox.types";
import type { RemoteAccessHostOptions } from "./host.types";

export interface DesktopRemoteAccessOptions
  extends Omit<RemoteAccessHostOptions, "environment" | "issuer" | "credentialCodec" | "control" | "session" | "botNotifications" | "inbox"> {
  account: Pick<AccountRuntime, "config" | "session" | "sessionToken">;
  /** Served to phones over the runtime API, and watched for what to push to them. */
  inbox: RemoteAccessHostOptions["inbox"] & Pick<InboxService, "subscribe">;
  /** The user's "Notify my phone" setting. */
  phonePushEnabled(): boolean;
}
