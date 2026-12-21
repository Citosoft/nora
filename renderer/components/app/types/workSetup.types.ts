import type { NativeProvider, PersonalizationRequest } from "@shared/ipc/types/personalizationGateway.types";
import type { ThreadModelDefault } from "@shared/types/personalization/threadModel.types";
import type { ProviderAccountView } from "./providerAccount.types";
import type { ModelCatalogState } from "./modelPicker.types";

export type WorkProvider = Extract<PersonalizationRequest, { kind: "install-provider" }>["provider"];
export type SetupStep = "download" | "check" | "login" | "models" | "save";
export interface WorkSetupProps { alternateLabel?: string; onDone(): void; }
export interface WorkSetupActions {
  providers: readonly NativeProvider[];
  preferred?: ThreadModelDefault;
  install(kind: WorkProvider): Promise<readonly NativeProvider[]>;
  read(provider: NativeProvider): Promise<ProviderAccountView>;
  login(provider: NativeProvider, before: ProviderAccountView, active: () => boolean): Promise<ProviderAccountView>;
  catalog(provider: NativeProvider): Promise<ModelCatalogState>;
  save(model: ThreadModelDefault): Promise<void>;
  progress(step: SetupStep): void;
  signal: AbortSignal;
}
