import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { nativeConversationBridge } from "@/components/app/clients/nativeRuntimeClient";
import { noraSystemClient } from "@/components/app/clients/noraSystemClient";
import { useNativeRuntimePorts } from "@/components/app/hooks/useNativeRuntimePorts";
import { completesSignIn, providerAccountViewFromRead, providerLoginMethodsFromRead } from "@/components/app/logic/providerAccountView";
import { invalidateModelCatalogs } from "@/components/app/logic/modelCatalogStore";
import { recordKnownProviderConnection } from "@/components/app/logic/providerConnectionStore";
import type { ProviderAccountView } from "@/components/app/types/providerAccount.types";
import type { NativeProvider } from "@shared/ipc/types/personalizationGateway.types";
import type { ProviderAccountAction, ProviderAccountResult, ProviderLoginMethod } from "@shared/types/provider/account.types";

const SIGN_IN_POLL_MS = 3_000;
const SIGN_IN_TIMEOUT_MS = 3 * 60_000;
const READ_FAILED: ProviderAccountView = { status: "error", message: "The provider instance runtime could not be reached. Check its configuration and refresh." };
const wait = (ms: number) => new Promise<void>((resolve) => { setTimeout(resolve, ms); });

export function providerInstanceAccountKey(kind: string, instanceId: string): string {
  return `${kind}:${instanceId}`;
}

/** Reads account status and drives official browser sign-in for each configured custom provider instance. */
export function useProviderInstanceAccounts() {
  const { boot } = useNativeRuntimePorts();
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

  const call = useCallback((provider: NativeProvider, action: ProviderAccountAction): Promise<ProviderAccountResult> =>
    nativeConversationBridge.account({
      schemaVersion: 1,
      environmentId: boot.environmentId,
      providerKind: provider.kind,
      instanceId: provider.instanceId,
      action
    }),
  [boot.environmentId]);

  const read = useCallback(async (provider: NativeProvider): Promise<ProviderAccountView> => {
    const key = providerInstanceAccountKey(provider.kind, provider.instanceId);
    try {
      const result = await call(provider, { kind: "read" });
      const methods = providerLoginMethodsFromRead(result);
      if (methods) setLoginMethods((previous) => new Map(previous).set(key, methods));
      const view = providerAccountViewFromRead(result);
      if (view.status === "ready") recordKnownProviderConnection(provider.kind, provider.instanceId, view.connection);
      return view;
    } catch {
      return READ_FAILED;
    }
  }, [call]);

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
    try {
      const started = await call(provider, methodId === undefined ? { kind: "login" } : { kind: "login", methodId });
      if (started.kind === "unavailable" || started.kind === "account") {
        if (isCurrent()) record(key, started.kind === "account" ? providerAccountViewFromRead(started) : { status: "error", message: started.message });
        return;
      }
      if (started.kind === "login") await noraSystemClient.openExternalUrl(started.authorizationUrl);
    } catch {
      if (isCurrent()) record(key, { status: "error", message: "Sign-in could not be started. Check the provider runtime and try again." });
      return;
    }
    const deadline = Date.now() + SIGN_IN_TIMEOUT_MS;
    let latest: ProviderAccountView = READ_FAILED;
    while (isCurrent() && Date.now() < deadline) {
      await wait(SIGN_IN_POLL_MS);
      if (!isCurrent()) return;
      latest = await read(provider);
      if (completesSignIn(before, latest)) {
        if (isCurrent()) {
          record(key, latest);
          invalidateModelCatalogs({ kind: provider.kind, instanceId: provider.instanceId });
        }
        return;
      }
    }
    if (isCurrent()) {
      record(key, latest);
      invalidateModelCatalogs({ kind: provider.kind, instanceId: provider.instanceId });
    }
  }, [call, customProviders, read, record]);

  return { views, loginMethods, signIn };
}
