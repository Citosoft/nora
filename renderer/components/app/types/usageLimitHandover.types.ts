import type { AgentCatalogEntry } from "@shared/appTypes";
import type { NativeBoot, NativeProvider } from "@shared/ipc/types/personalizationGateway.types";
import type { ConversationRun, ExecutionFailure, ProviderBinding } from "@shared/types/conversation/contracts.types";
import type { ThreadModelDefault } from "@shared/types/personalization/threadModel.types";
import type { NativeWorkspace } from "@shared/types/personalization/workspaces.types";
import type { ConversationClient } from "./conversationClient.types";
import type { ModelCatalogState } from "./modelPicker.types";

export type UsageLimitRunSummary = Pick<ConversationRun, "id" | "state" | "failure" | "updatedAt">;

export interface UsageLimitPromptCheckInput {
  visible: boolean;
  canChangeProvider: boolean;
  hasAlternativeProviders: boolean;
  run: UsageLimitRunSummary | null;
  dismissed: boolean;
  observedLive: boolean;
  now?: Date;
}

export interface ResolveHandoverBindingInput {
  provider: NativeProvider | null;
  catalog: ModelCatalogState;
  currentProvider: ProviderBinding | null;
  modelId: string | null;
  defaults: ThreadModelDefault | null;
  favorites: readonly ThreadModelDefault[];
  subagentDefault: ThreadModelDefault | null;
}

export interface UseUsageLimitHandoverInput {
  conversationId: string | null;
  viewLoaded: boolean;
  visible: boolean;
  canChangeProvider: boolean;
  hasActiveRun: boolean;
  latestRun: UsageLimitRunSummary | null;
  currentProvider: ProviderBinding | null;
  providers: readonly NativeProvider[];
  agentCatalog: readonly Pick<AgentCatalogEntry, "id" | "enabled">[] | null | undefined;
}

export interface UseUsageLimitHandoverResult {
  open: boolean;
  failure: ExecutionFailure | null;
  alternatives: readonly NativeProvider[];
  canOfferHandover: boolean;
  openDialog(): void;
  dismissDialog(): void;
  markHandled(): void;
}

export interface UsageLimitHandoverDialogProps {
  open: boolean;
  failure: ExecutionFailure | null;
  currentProvider: ProviderBinding;
  alternatives: readonly NativeProvider[];
  allProviders: readonly NativeProvider[];
  state: NativeBoot;
  workspace: NativeWorkspace;
  client: ConversationClient;
  onDismiss(): void;
  onHandover(nextProvider: ProviderBinding): Promise<void>;
  onOpenProviderSettings?: () => void;
}
