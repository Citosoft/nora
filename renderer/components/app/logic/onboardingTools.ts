import type {
  OnboardingSignIns,
  OnboardingToolPartition,
  OnboardingToolSignIn
} from "@/components/app/types/onboardingTools.types";
import { nativeProviderKey } from "@/components/app/logic/modelCatalogStore";
import type { ModelCatalogState } from "@/components/app/types/modelPicker.types";
import type { NativeProvider } from "@shared/ipc/types/personalizationGateway.types";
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

/** Where each enabled main provider's sign-in stands, keyed by tool ID. */
export function onboardingSignIns(tools: readonly AgentCatalogEntry[], providers: readonly NativeProvider[],
  catalog: (key: string) => ModelCatalogState): OnboardingSignIns {
  const signIns = new Map<string, OnboardingToolSignIn>();
  for (const { id } of tools.filter((tool) => tool.detected && tool.enabled)) {
    const provider = providers.find((entry) => entry.kind === id);
    signIns.set(id, provider ? toolSignIn(provider, catalog(nativeProviderKey(provider))) : { status: "unknown" });
  }
  return signIns;
}

function toolSignIn(provider: NativeProvider, state: ModelCatalogState): OnboardingToolSignIn {
  if (state.status === "idle" || state.status === "loading") return { status: "checking" };
  if (state.status === "unavailable") return { status: "unknown" };
  return state.catalog.authentication === "required" ? { status: "signed-out", provider } : { status: "ready" };
}

/** Counts only providers known to be signed in as ready, so nobody finishes setup believing a signed-out one will answer. */
export function onboardingToolsStatus({ featured, extras }: OnboardingToolPartition, signIns: OnboardingSignIns): string {
  const installed = [...featured, ...extras].filter((tool) => tool.detected);
  if (!installed.length) return "Install a provider below to start coding with agents";
  if (!installed.some((tool) => tool.enabled)) return `${installed.length} detected — enable at least one to get started`;
  const statuses = [...signIns.values()].map((entry) => entry.status);
  const ready = statuses.filter((status) => status === "ready").length;
  if (ready) return `${ready} ${ready === 1 ? "provider" : "providers"} ready in Nora`;
  if (statuses.includes("checking")) return "Checking which providers are signed in…";
  if (statuses.includes("signed-out")) return "Sign in to at least one provider to get started";
  const enabled = installed.filter((tool) => tool.enabled).length;
  return `${enabled} ${enabled === 1 ? "provider" : "providers"} installed`;
}
