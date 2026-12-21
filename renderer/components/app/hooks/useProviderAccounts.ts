import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { nativeConversationBridge } from "@/components/app/clients/nativeRuntimeClient";
import { noraSystemClient } from "@/components/app/clients/noraSystemClient";
import { useNativeRuntimePorts } from "@/components/app/hooks/useNativeRuntimePorts";
import { enabledAccountProviders } from "@/components/app/logic/enabledAccountProviders";
import { completesSignIn, providerAccountViewFromRead, providerLoginMethodsFromRead } from "@/components/app/logic/providerAccountView";
import { invalidateModelCatalogs } from "@/components/app/logic/modelCatalogStore";
import { recordKnownProviderConnection } from "@/components/app/logic/providerConnectionStore";
import type { ProviderAccountView } from "@/components/app/types/providerAccount.types";
import type { NativeProvider } from "@shared/ipc/types/personalizationGateway.types";
import type { ProviderAccountAction, ProviderAccountResult, ProviderLoginMethod } from "@shared/types/provider/account.types";

const SIGN_IN_POLL_MS = 3_000;
const SIGN_IN_TIMEOUT_MS = 3 * 60_000;
const READ_FAILED: ProviderAccountView = { status: "error", message: "The provider runtime could not be reached. Check its configuration and refresh." };
const wait = (ms: number) => new Promise<void>((resolve) => { setTimeout(resolve, ms); });

/** Reads each enabled native provider's account through its runtime, and drives browser sign-in until the account changes. */
export function useProviderAccounts(enabledToolIds: readonly string[], instanceId?: string) {
  const { boot } = useNativeRuntimePorts();
  // Keyed by provider kind, which is also the agent catalog id, so settings can look providers up by tool id.
  const [views, setViews] = useState<ReadonlyMap<string, ProviderAccountView>>(() => new Map());
  // Kept apart from views so a failed read or a sign-in in progress still offers the runtime's sign-in options.
  const [loginMethods, setLoginMethods] = useState<ReadonlyMap<string, readonly ProviderLoginMethod[]>>(() => new Map());
  const generation = useRef(0);
  // Mirrors views for sign-in, which must compare against the account shown when it started without re-subscribing.
  const latestViews = useRef<Map<string, ProviderAccountView>>(new Map());
  const record = useCallback((kind: NativeProvider["kind"], view: ProviderAccountView) => {
    latestViews.current.set(kind, view);
    setViews((previous) => new Map(previous).set(kind, view));
  }, []);
  const call = useCallback((provider: NativeProvider, action: ProviderAccountAction): Promise<ProviderAccountResult> =>
    nativeConversationBridge.account({ schemaVersion: 1, environmentId: boot.environmentId, providerKind: provider.kind, instanceId: provider.instanceId, action }),
  [boot.environmentId]);
  const read = useCallback(async (provider: NativeProvider): Promise<ProviderAccountView> => {
    try {
      const result = await call(provider, { kind: "read" });
      const methods = providerLoginMethodsFromRead(result);
      if (methods) setLoginMethods((previous) => new Map(previous).set(provider.kind, methods));
      const view = providerAccountViewFromRead(result);
      if (view.status === "ready") recordKnownProviderConnection(provider.kind, provider.instanceId, view.connection);
      return view;
    } catch { return READ_FAILED; }
  }, [call]);

  const forget = useCallback((kind: string) => {
    latestViews.current.delete(kind);
    setViews((previous) => { const next = new Map(previous); next.delete(kind); return next; });
  }, []);

  // A new runtime set (rediscovery or Refresh) drops every reading, so each enabled provider is checked afresh.
  useEffect(() => {
    latestViews.current = new Map();
    setViews(new Map());
    return () => { generation.current++; };
  }, [boot.providers]);

  // Only enabled providers are asked for sign-in; enabling one reads it, disabling one forgets it.
  const scoped = useMemo(() => enabledAccountProviders(boot.providers, enabledToolIds, instanceId), [boot.providers, enabledToolIds, instanceId]);
  useEffect(() => {
    const inScope = new Set<string>(scoped.map((provider) => provider.kind));
    for (const kind of [...latestViews.current.keys()]) if (!inScope.has(kind)) forget(kind);
    const current = generation.current;
    for (const provider of scoped) {
      if (latestViews.current.has(provider.kind)) continue;
      record(provider.kind, { status: "loading" });
      void read(provider).then((view) => {
        if (generation.current === current && latestViews.current.has(provider.kind)) record(provider.kind, view);
      });
    }
  }, [scoped, read, record, forget]);

  // Setup may have just installed a provider that was absent from the boot captured by this render.
  const login = useCallback(async (provider: NativeProvider, before: ProviderAccountView | undefined,
    isCurrent: () => boolean, methodId?: string): Promise<ProviderAccountView> => {
    try {
      const started = await call(provider, methodId === undefined ? { kind: "login" } : { kind: "login", methodId });
      if (started.kind === "unavailable" || started.kind === "account") {
        return providerAccountViewFromRead(started);
      }
      if (isCurrent() && started.kind === "login") await noraSystemClient.openExternalUrl(started.authorizationUrl);
    } catch {
      return { status: "error", message: "Sign-in could not be started. Please try again." };
    }
    // Browser sign-in completes outside Nora, so poll the runtime until it reports an account or the attempt times out.
    const deadline = Date.now() + SIGN_IN_TIMEOUT_MS;
    let latest: ProviderAccountView = READ_FAILED;
    while (isCurrent() && Date.now() < deadline) {
      await wait(SIGN_IN_POLL_MS);
      if (!isCurrent()) break;
      latest = await read(provider);
      if (completesSignIn(before, latest)) break;
    }
    return latest;
  }, [call, read]);

  const signIn = useCallback(async (kind: string, methodId?: string): Promise<void> => {
    const provider = scoped.find((entry) => entry.kind === kind);
    if (!provider) return;
    const current = generation.current;
    const isCurrent = () => generation.current === current;
    const before = latestViews.current.get(provider.kind);
    record(provider.kind, { status: "signing-in" });
    const result = await login(provider, before, isCurrent, methodId);
    if (isCurrent()) {
      record(provider.kind, result);
      invalidateModelCatalogs({ kind: provider.kind, instanceId: provider.instanceId });
    }
  }, [scoped, login, record]);

  return { views, loginMethods, signIn, read, login };
}
