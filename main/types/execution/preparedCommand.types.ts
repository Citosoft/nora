import type { ProviderConnectionKind } from "@shared/types/provider/account.types";
import type { WorkspaceRef } from "@shared/types/conversation/contracts.types";
import type { RoleSelection } from "@shared/types/personalization/roles.types";
import type { BotSnapshot, DirectDescriptor, GroupDescriptor } from "@shared/types/bots/bots.types";
import type { ImportedHistory } from "./externalSessions.types";
import type { PreparedFork } from "./fork.types";
import type { PreparedProviderTransition } from "./providerTransition.types";
import type { FollowUpSteering } from "./steering.types";

/** Inputs the host resolves before admitting a command; they shape decisions but are not part of command identity. */
export interface PreparedCommand {
  providerConnection?: ProviderConnectionKind;
  workspace?: WorkspaceRef;
  role?: RoleSelection | null;
  bot?: BotSnapshot;
  group?: GroupDescriptor;
  direct?: DirectDescriptor;
  importedHistory?: ImportedHistory;
  fork?: PreparedFork;
  steerFollowUp?: FollowUpSteering;
  providerTransition?: PreparedProviderTransition;
}
