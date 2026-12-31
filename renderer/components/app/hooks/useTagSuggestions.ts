import { createElement, useMemo } from "react";
import { composerTagOptions } from "@/components/app/logic/composerTagOptions";
import { checkoutModelCatalog, nativeProviderKey } from "@/components/app/logic/modelCatalogStore";
import { ComposerTagIcon } from "@/components/app/shared/ComposerTagPill";
import type { ComposerSuggestionOption, ComposerTagSource } from "@/components/app/types/composerInput.types";
import type { NativeProvider } from "@shared/ipc/types/personalizationGateway.types";
import { useModelCatalogs } from "./useModelCatalogs";
import { useRemoteHost } from "./useRemoteHost";
import { useRemoteRuntimes } from "./useRemoteRuntimes";

const NO_PROVIDERS: readonly NativeProvider[] = [];

/** Devices and models to offer after "@". Reading models can start their runtimes, so they load only once `active`. */
export function useTagSuggestions(source: ComposerTagSource | undefined, active: boolean): { options: ComposerSuggestionOption[]; loading: boolean } {
  const { hosts } = useRemoteRuntimes();
  // A thread on another computer uses that computer's list of devices, and a server has none.
  const remote = useRemoteHost() !== null;
  const store = useMemo(() => source ? checkoutModelCatalog({ client: source.client, workspace: source.workspace }) : null, [source]);
  const providers = active && source ? source.providers : NO_PROVIDERS;
  const catalog = useModelCatalogs(store, providers);
  return useMemo(() => {
    if (!active || !source) return { options: [], loading: false };
    const states = providers.map((provider) => ({ provider, state: catalog(nativeProviderKey(provider)) }));
    return {
      options: composerTagOptions(remote ? [] : hosts.map((host) => host.runtime), states).map(({ tag, detail, insertText }) => ({
        id: insertText, name: tag.name, detail, kind: tag.kind, insertText, icon: createElement(ComposerTagIcon, { tag, className: "size-4 shrink-0" }) })),
      loading: states.some(({ state }) => state.status === "idle" || state.status === "loading")
    };
  }, [active, source, remote, hosts, providers, catalog]);
}
