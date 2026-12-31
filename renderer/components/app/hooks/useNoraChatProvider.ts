import { useMemo } from "react";
import { noraChatProvider } from "@shared/bots/noraChat";
import { useNativeModelCatalog } from "@/components/app/hooks/useNativeModelCatalog";
import { useNativeRuntimePorts } from "@/components/app/hooks/useNativeRuntimePorts";
import { useUsableProviders } from "@/components/app/hooks/useUsableProviders";
import { checkoutModelCatalog } from "@/components/app/logic/modelCatalogStore";
import type { WorkspaceRef } from "@shared/types/conversation/contracts.types";

/** The provider Nora's chat starts work on in this workspace, and its catalog; no workspace asks nothing. */
export function useNoraChatProvider(workspace: WorkspaceRef | null) {
  const { boot, store: { client } } = useNativeRuntimePorts();
  const store = useMemo(() => workspace && checkoutModelCatalog({ client, workspace }), [client, workspace]);
  const usable = useUsableProviders(store);
  const provider = useMemo(() => workspace && noraChatProvider(boot.providers, boot.personalization, usable),
    [workspace, boot.providers, boot.personalization, usable]);
  return { provider, catalog: useNativeModelCatalog(store, provider) };
}
