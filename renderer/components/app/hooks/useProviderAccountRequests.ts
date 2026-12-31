import { useCallback } from "react";
import { nativeConversationBridge } from "@/components/app/clients/nativeRuntimeClient";
import { noraSystemClient } from "@/components/app/clients/noraSystemClient";
import { useNativeRuntimePorts } from "@/components/app/hooks/useNativeRuntimePorts";
import { invalidateModelCatalogs } from "@/components/app/logic/modelCatalogStore";
import { providerAccountViewFromRead, providerLoginMethodsFromRead } from "@/components/app/logic/providerAccountView";
import { recordKnownProviderConnection } from "@/components/app/logic/providerConnectionStore";
import { ACCOUNT_READ_FAILED, runProviderSignIn } from "@/components/app/logic/providerSignIn";
import type { ProviderAccountView, ProviderSignInAttempt, ProviderSignInResult } from "@/components/app/types/providerAccount.types";
import type { NativeProvider } from "@shared/ipc/types/personalizationGateway.types";
import type { ProviderAccountAction, ProviderAccountResult, ProviderLoginMethod } from "@shared/types/provider/account.types";

type Provider = Pick<NativeProvider, "kind" | "instanceId">;

function remember({ kind, instanceId }: Provider, view: ProviderAccountView): void {
  if (view.status === "ready") recordKnownProviderConnection(kind, instanceId, view.connection);
}

/** Reads and signs in the accounts of this computer's providers, wherever that is offered. */
export function useProviderAccountRequests() {
  const { boot } = useNativeRuntimePorts();
  const call = useCallback(({ kind, instanceId }: Provider, action: ProviderAccountAction): Promise<ProviderAccountResult> =>
    nativeConversationBridge.account({ schemaVersion: 1, environmentId: boot.environmentId, providerKind: kind, instanceId, action }),
  [boot.environmentId]);

  /** `loginMethods` is null when the reply carries none, so the last known options stay. */
  const readAccount = useCallback(async (provider: Provider): Promise<{ view: ProviderAccountView; loginMethods: readonly ProviderLoginMethod[] | null }> => {
    try {
      const result = await call(provider, { kind: "read" });
      const view = providerAccountViewFromRead(result);
      remember(provider, view);
      return { view, loginMethods: providerLoginMethodsFromRead(result) };
    } catch { return { view: ACCOUNT_READ_FAILED, loginMethods: null }; }
  }, [call]);

  const signInAccount = useCallback(async (provider: Provider, attempt: ProviderSignInAttempt): Promise<ProviderSignInResult> => {
    const result = await runProviderSignIn({ call: (action) => call(provider, action), openUrl: (url) => noraSystemClient.openExternalUrl(url),
      wait: (delayMs) => new Promise((resolve) => { setTimeout(resolve, delayMs); }), now: Date.now }, attempt);
    remember(provider, result.view);
    if (attempt.isCurrent()) invalidateModelCatalogs({ kind: provider.kind, instanceId: provider.instanceId });
    return result;
  }, [call]);

  return { readAccount, signInAccount };
}
