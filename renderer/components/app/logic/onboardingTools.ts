import type {
  OnboardingToolPartition,
  OnboardingToolsSummary
} from "@/components/app/types/onboardingTools.types";
import type { AgentCatalogEntry } from "@shared/appTypes";

/**
 * Primary coding agent providers highlighted in the onboarding tools step,
 * in visual display order.
 */
export const FEATURED_ONBOARDING_TOOL_IDS = ["claude", "codex", "antigravity"] as const;

const FEATURED_TOOL_ORDER = new Map<string, number>(
  FEATURED_ONBOARDING_TOOL_IDS.map((id, index) => [id, index])
);

function getExtraSortRank(tool: AgentCatalogEntry): number {
  if (tool.detected && tool.enabled) return 0;
  if (tool.detected) return 1;
  return 2;
}

/**
 * Splits the agent catalog into the 3 featured primary providers (ordered as
 * Claude Code, Codex, Antigravity) and the remaining extra providers (with
 * already-detected extras floated to the top while preserving catalog order
 * within each tier).
 */
export function partitionOnboardingTools(tools: readonly AgentCatalogEntry[]): OnboardingToolPartition {
  const featured: AgentCatalogEntry[] = [];
  const extras: AgentCatalogEntry[] = [];

  for (const tool of tools) {
    if (FEATURED_TOOL_ORDER.has(tool.id)) {
      featured.push(tool);
    } else {
      extras.push(tool);
    }
  }

  featured.sort(
    (a, b) => (FEATURED_TOOL_ORDER.get(a.id) ?? Number.MAX_SAFE_INTEGER) - (FEATURED_TOOL_ORDER.get(b.id) ?? Number.MAX_SAFE_INTEGER)
  );

  extras.sort((a, b) => getExtraSortRank(a) - getExtraSortRank(b));

  return { featured, extras };
}

export function summarizeOnboardingTools(partition: OnboardingToolPartition): OnboardingToolsSummary {
  const featuredDetectedCount = partition.featured.filter((tool) => tool.detected).length;
  const featuredReadyCount = partition.featured.filter((tool) => tool.detected && tool.enabled).length;
  const extrasDetectedCount = partition.extras.filter((tool) => tool.detected).length;
  const extrasReadyCount = partition.extras.filter((tool) => tool.detected && tool.enabled).length;

  return {
    featuredReadyCount,
    featuredDetectedCount,
    featuredTotalCount: partition.featured.length,
    extrasDetectedCount,
    extrasReadyCount,
    totalDetectedCount: featuredDetectedCount + extrasDetectedCount,
    totalReadyCount: featuredReadyCount + extrasReadyCount
  };
}
