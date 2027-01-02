import type { SecretCodec } from "@main/types/secretEncryption.types";
import type { RuntimeEnvironment } from "@shared/types/remote-access/directory.types";
import type { RemoteCoordinatorOptions } from "./coordinator.types";
import type { RuntimeApiOptions } from "./http/runtime.types";
import type { AgentAccountsDeps } from "./agentAccounts.types";
import type { RemoteConnectorsDeps } from "./connectors.types";
import type { RemoteWorkspacesDeps } from "./workspaces.types";
import type { ProviderUsageReader } from "./providerUsage.types";

/** What a desktop and a server each supply to be reachable from the account's other devices. */
export interface RemoteAccessHostOptions extends Pick<RemoteCoordinatorOptions, "control" | "session" | "onChanged">,
  Pick<RuntimeApiOptions, "inbox" | "boot" | "respondOrgApproval" | "readOrgThread" | "replyOrgThread" | "botNotifications" | "botAllowance" | "runtimeVersion"> {
  host: RuntimeApiOptions["host"] & AgentAccountsDeps["host"];
  environment: RuntimeEnvironment;
  directory: string;
  /** Where uploads are stored: the same folder as this computer's own attachments, so providers and thumbnails trust one place. */
  attachmentDirectory: string;
  name: string;
  /** Origin of the account service whose public keys verify callers; null while account sign-in is not configured. */
  issuer: string | null;
  /** This computer's connectors and what they are asking, for its other devices to answer. */
  connectors: RemoteConnectorsDeps;
  /** Offers a folder on this computer as a workspace and returns its ID. */
  addFolder: RemoteWorkspacesDeps["addFolder"];
  /** Protects the tunnel credential at rest. */
  credentialCodec: SecretCodec;
  /** Reads a provider's plan usage; calls are shared for a minute before they reach it. */
  providerUsage: ProviderUsageReader;
  software: NonNullable<RuntimeApiOptions["software"]>;
  routines: NonNullable<RuntimeApiOptions["routines"]>;
  management: NonNullable<RuntimeApiOptions["management"]>;
}
