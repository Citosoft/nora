import type { AppSoftware, ProviderSoftware, Software } from "@shared/types/software-updates/software.types";
import type { RuntimeProviderKind } from "@shared/types/provider/providerKind.types";

/** An agent program on a computer that Nora can run. */
export interface ComputerAgent {
  kind: RuntimeProviderKind;
  label: string;
  version: string | null;
  latest: string | null;
  update: ProviderSoftware["update"];
}
export interface ComputerAgentsView {
  installed: readonly ComputerAgent[];
  /** Ones Nora can download there by itself, including while it does. */
  installable: readonly ComputerAgent[];
  app: AppSoftware | null;
  /** Something is being installed or updated, so the computer is asked again soon. */
  working: boolean;
  /** Updating Nora restarts it, which would cut short an agent being updated. */
  canUpdateApp: boolean;
}
export type ReadComputerAgents = (software: Software) => ComputerAgentsView;
