import type { AccountRuntime } from "@main/types/account/runtime.types";
import type { ProviderUsageReader } from "./providerUsage.types";
import type { RuntimeApiOptions } from "./http/runtime.types";
import type { RemoteAccessView } from "@shared/types/remote-access/remoteAccess.types";
import type { InboxService } from "@main/types/inbox/inbox.types";

export interface DesktopRemoteAccessOptions {
  directory: string;
  /** Where phone uploads are stored: the same folder as desktop attachments, so providers and thumbnails trust one place. */
  attachmentDirectory: string;
  runtimeVersion: string;
  name: string;
  account: Pick<AccountRuntime, "config" | "session" | "sessionToken">;
  host: RuntimeApiOptions["host"];
  /** Served to phones over the runtime API, and watched for what to push to them. */
  inbox: RuntimeApiOptions["inbox"] & Pick<InboxService, "subscribe">;
  respondOrgApproval?: RuntimeApiOptions["respondOrgApproval"];
  readOrgThread?: RuntimeApiOptions["readOrgThread"];
  replyOrgThread?: RuntimeApiOptions["replyOrgThread"];
  /** Reads a provider's plan usage; calls are shared for a minute before they reach it. */
  providerUsage: ProviderUsageReader;
  routines: NonNullable<RuntimeApiOptions["routines"]>;
  boot: RuntimeApiOptions["boot"];
  management: NonNullable<RuntimeApiOptions["management"]>;
  /** The user's "Notify my phone" setting. */
  phonePushEnabled(): boolean;
  onChanged(view: RemoteAccessView): void;
}
