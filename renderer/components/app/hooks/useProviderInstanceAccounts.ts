import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNativeRuntimePorts } from "@/components/app/hooks/useNativeRuntimePorts";
import { useProviderAccountRequests } from "@/components/app/hooks/useProviderAccountRequests";
import type { ProviderAccountView } from "@/components/app/types/providerAccount.types";
import type { NativeProvider } from "@shared/ipc/types/personalizationGateway.types";
import type { ProviderLoginMethod } from "@shared/types/provider/account.types";

export function providerInstanceAccountKey(kind: string, instanceId: string): string {
  return `${kind}:${instanceId}`;
}

/** Reads account status and drives official browser sign-in for each configured custom provider instance. */
export function useProviderInstanceAccounts() {
  const { boot } = useNativeRuntimePorts();
  const { readAccount, signInAccount } = useProviderAccountRequests();
  const [views, setViews] = useState<ReadonlyMap<string, ProviderAccountView>>(() => new Map());
  const [loginMethods, setLoginMethods] = useState<ReadonlyMap<string, readonly ProviderLoginMethod[]>>(() => new Map());
  const generation = useRef(0);
  const latestViews = useRef<Map<string, ProviderAccountView>>(new Map());

  const customProviders = useMemo(
    () => boot.providers.filter((provider) => provider.instanceId !== "local"),
    [boot.providers]
  );

  const record = useCallback((key: string, view: ProviderAccountView) => {
    latestViews.current.set(key, view);
    setViews((previous) => new Map(previous).set(key, view));
  }, []);

  const read = useCallback(async (provider: NativeProvider): Promise<ProviderAccountView> => {
    const { view, loginMethods: methods } = await readAccount(provider);
    if (methods) setLoginMethods((previous) => new Map(previous).set(providerInstanceAccountKey(provider.kind, provider.instanceId), methods));
    return view;
  }, [readAccount]);

  useEffect(() => {
    latestViews.current = new Map();
    setViews(new Map());
    const current = ++generation.current;
    for (const provider of customProviders) {
      const key = providerInstanceAccountKey(provider.kind, provider.instanceId);
      record(key, { status: "loading" });
      void read(provider).then((view) => {
        if (generation.current === current) record(key, view);
      });
    }
    return () => { generation.current++; };
  }, [customProviders, read, record]);

  const signIn = useCallback(async (kind: string, instanceId: string, methodId?: string): Promise<void> => {
    const provider = customProviders.find((entry) => entry.kind === kind && entry.instanceId === instanceId);
    if (!provider) return;
    const key = providerInstanceAccountKey(kind, instanceId);
    const current = generation.current;
    const isCurrent = () => generation.current === current;
    const before = latestViews.current.get(key);
    record(key, { status: "signing-in" });
    const { view } = await signInAccount(provider, { before, methodId, isCurrent });
    if (isCurrent()) record(key, view);
  }, [customProviders, record, signInAccount]);

  return { views, loginMethods, signIn };
}
