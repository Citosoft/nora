import { useMemo } from "react";
import { useModelCatalogs } from "@/components/app/hooks/useModelCatalogs";
import { useNativeRuntimePorts } from "@/components/app/hooks/useNativeRuntimePorts";
import { useRuntimeProviderSync } from "@/components/app/hooks/useRuntimeProviderSync";
import { useStableIds } from "@/components/app/hooks/useStableIds";
import { checkoutModelCatalog } from "@/components/app/logic/modelCatalogStore";
import { onboardingSignIns } from "@/components/app/logic/onboardingTools";
import type { OnboardingSignIns } from "@/components/app/types/onboardingTools.types";
import type { AgentCatalogEntry } from "@shared/appTypes";

/** Connects the main providers installed during onboarding and reads whether each is signed in. */
export function useOnboardingSignIns(tools: readonly AgentCatalogEntry[]): OnboardingSignIns {
  const { boot, store: { client } } = useNativeRuntimePorts();
  const enabledIds = useStableIds(tools.filter((tool) => tool.detected && tool.enabled).map((tool) => tool.id));
  useRuntimeProviderSync(enabledIds);
  // Accounts belong to this computer, not a workspace; the Personal one is always there to ask from.
  const workspace = (boot.workspaces.find((entry) => entry.kind === "personal") ?? boot.workspaces[0])?.workspace ?? null;
  const store = useMemo(() => workspace && checkoutModelCatalog({ client, workspace }), [client, workspace]);
  const providers = useMemo(() => enabledIds.flatMap((id) => boot.providers.find((entry) => entry.kind === id) ?? []), [enabledIds, boot.providers]);
  const catalog = useModelCatalogs(store, providers);
  return useMemo(() => onboardingSignIns(tools, boot.providers, catalog), [tools, boot.providers, catalog]);
}
