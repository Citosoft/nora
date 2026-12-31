import type { AgentCatalogEntry } from "@shared/appTypes";
import type { NativeProvider } from "@shared/ipc/types/personalizationGateway.types";
import type { StartupDependencyReport } from "@shared/types/startupDependency.types";
import type { MouseEvent } from "react";

export interface OnboardingToolPartition {
  featured: AgentCatalogEntry[];
  extras: AgentCatalogEntry[];
}

/** An installed, enabled agent's sign-in. `unknown` covers one Nora has not connected or cannot read. */
export type OnboardingToolSignIn =
  | { status: "checking" | "ready" | "unknown" }
  | { status: "signed-out"; provider: NativeProvider };

export type OnboardingSignIns = ReadonlyMap<string, OnboardingToolSignIn>;

export interface FeaturedProviderStatusProps {
  tool: AgentCatalogEntry;
  isInstalling: boolean;
  signIn: OnboardingToolSignIn | null;
}

export interface OnboardingToolsStepProps {
  tools: AgentCatalogEntry[];
  installCommandDrafts: Record<string, string>;
  dependencyReport: StartupDependencyReport;
  isRefreshingTools: boolean;
  onRefreshTools: () => void;
  onOpenInstallPopover: (toolId: string, event: MouseEvent<HTMLButtonElement>) => void;
  onSetToolEnabled: (toolId: string, enabled: boolean) => void;
  onGoToDependencies: () => void;
}
