import { LOCAL_ENVIRONMENT_ID } from "@shared/conversations/environment";
import type { NativeProvider } from "@shared/ipc/types/personalizationGateway.types";
import type { ManagedModelCatalogStore, ModelCatalogDeps, ModelCatalogState, ModelCatalogStore } from "@/components/app/types/modelPicker.types";
import { recordKnownProviderConnection } from "./providerConnectionStore";

const idle: ModelCatalogState = { status: "idle" };

export function nativeProviderKey(provider: Pick<NativeProvider, "kind" | "instanceId">): string {
  return JSON.stringify([provider.kind, provider.instanceId]);
}

// Catalogs belong to an execution client and environment, shared across checkouts and branches.
const clients = new WeakMap<ModelCatalogDeps["client"], Map<string, ManagedModelCatalogStore>>();
const activeStores = new Set<ManagedModelCatalogStore>();
const MAX_ENVIRONMENTS = 32;

export function checkoutModelCatalog(deps: ModelCatalogDeps): ModelCatalogStore {
  const { client, workspace } = deps;
  let stores = clients.get(client);
  if (!stores) { stores = new Map(); clients.set(client, stores); }
  const key = workspace.environmentId;
  let store = stores.get(key);
  if (!store) {
    store = createManagedCatalogStore(deps);
    activeStores.add(store);
  } else {
    store.setWorkspace(workspace);
  }
  stores.delete(key);
  stores.set(key, store);
  if (stores.size > MAX_ENVIRONMENTS) {
    const oldest = stores.keys().next();
    if (!oldest.done) {
      const removed = stores.get(oldest.value);
      stores.delete(oldest.value);
      if (removed) activeStores.delete(removed);
    }
  }
  return store;
}

/**
 * Invalidates cached renderer catalogs after sign-in, account switch, or provider refresh,
 * refreshing active entries in the background without flashing a loading state.
 */
export function invalidateModelCatalogs(provider?: Pick<NativeProvider, "kind" | "instanceId">): void {
  for (const store of activeStores) {
    store.invalidate(provider);
  }
}

/** One environment-scoped catalog source for both the committed selection and popover browsing. */
export function createModelCatalogStore(deps: ModelCatalogDeps): ModelCatalogStore {
  return createManagedCatalogStore(deps);
}

function createManagedCatalogStore({ client, workspace: initialWorkspace }: ModelCatalogDeps): ManagedModelCatalogStore {
  let currentWorkspace = initialWorkspace;
  const states = new Map<string, ModelCatalogState>();
  const knownProviders = new Map<string, Pick<NativeProvider, "kind" | "instanceId">>();
  const pending = new Map<string, Promise<void>>();
  const freshUntil = new Map<string, number>();
  const listeners = new Set<() => void>();
  const publish = (key: string, state: ModelCatalogState): void => {
    states.set(key, state);
    if (state.status === "available" || state.status === "unavailable") {
      freshUntil.set(key, Date.now() + (state.status === "available" ? 5 * 60_000 : 30_000));
    }
    for (const listener of [...listeners]) {
      try { listener(); } catch { /* A view observer cannot invalidate a discovered catalog. */ }
    }
  };
  const load = (provider: Pick<NativeProvider, "kind" | "instanceId">, refresh = false): Promise<void> => {
    const key = nativeProviderKey(provider);
    knownProviders.set(key, { kind: provider.kind, instanceId: provider.instanceId });
    const loading = pending.get(key);
    if (loading) return loading;
    if (!refresh && Date.now() < (freshUntil.get(key) ?? 0)) return Promise.resolve();

    const workspace = currentWorkspace;
    const work = Promise.resolve().then(() => client.catalog(provider.kind, provider.instanceId, workspace)).then((result) => {
      if (result.status === "available" && (result.catalog.kind !== provider.kind || result.catalog.instanceId !== provider.instanceId)) {
        throw new Error("Catalog identity does not match its provider");
      }
      if (result.status === "available") {
        // That store describes this computer's accounts; another computer may be signed in differently.
        if (workspace.environmentId === LOCAL_ENVIRONMENT_ID) recordKnownProviderConnection(provider.kind, provider.instanceId, result.catalog.connection);
      }
      publish(key, result);
    }).catch(() => {
      publish(key, { status: "unavailable", failure: { code: "provider",
        message: "Models could not be loaded. Check this provider's runtime and sign-in, then try again.", retryable: true } });
    }).finally(() => {
      if (pending.get(key) === work) pending.delete(key);
    });
    pending.set(key, work);
    if (states.get(key)?.status !== "available") publish(key, { status: "loading" });
    return work;
  };
  return {
    get: (key) => states.get(key) ?? idle,
    subscribe(listener) { listeners.add(listener); return () => { listeners.delete(listener); }; },
    load,
    setWorkspace(workspace) { currentWorkspace = workspace; },
    invalidate(provider) {
      if (provider) {
        const key = nativeProviderKey(provider);
        freshUntil.delete(key);
        if (states.has(key)) void load(provider, true);
        return;
      }
      freshUntil.clear();
      for (const [key, entry] of knownProviders) {
        if (states.has(key)) void load(entry, true);
      }
    }
  };
}

export async function readCheckoutModelCatalog(deps: ModelCatalogDeps, provider: Pick<NativeProvider, "kind" | "instanceId">): Promise<ModelCatalogState> {
  const store = checkoutModelCatalog(deps);
  await store.load(provider);
  return store.get(nativeProviderKey(provider));
}
