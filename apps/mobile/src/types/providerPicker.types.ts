import type { ProviderBinding } from "@shared/types/conversation/contracts.types";
import type { UsageSource } from "./providerUsage.types";
import type { ProviderCatalog } from "@shared/types/provider/catalog.types";

export interface ProviderPickerProps {
  providers: readonly { label: string; catalog: ProviderCatalog }[];
  value: ProviderBinding | null;
  onChange(value: ProviderBinding): void;
  disabled?: boolean;
  /** Set when the models couldn't be loaded, with a way to try again. */
  problem?: string | null;
  onRefresh?: () => void;
  /** Shows the chosen provider's plan usage, on computers that offer it. */
  usage?: UsageSource | undefined;
}

export interface ProviderPickerChoice {
  projectId: string | null;
  binding: ProviderBinding;
}

export interface ChoiceChipsProps {
  label: string;
  options: readonly { id: string; text: string; warning?: boolean }[];
  selectedId: string | null;
  onSelect: (id: string) => void;
}
