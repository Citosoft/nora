import type { AgentCatalogEntry } from "@shared/appTypes";
import type { StartupDependencyReport } from "@shared/types/startupDependency.types";
import type { MouseEvent } from "react";

export interface OnboardingToolPartition {
  featured: AgentCatalogEntry[];
  extras: AgentCatalogEntry[];
}

export interface OnboardingToolsSummary {
  featuredReadyCount: number;
  featuredDetectedCount: number;
  featuredTotalCount: number;
  extrasDetectedCount: number;
  extrasReadyCount: number;
  totalDetectedCount: number;
  totalReadyCount: number;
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
