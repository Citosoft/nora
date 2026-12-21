import { defaultNativeModelId } from "@shared/conversations/modelDefaults";
import { resolveProviderBinding } from "@shared/conversations/providerBinding";
import type { WorkProvider, WorkSetupActions } from "@/components/app/types/workSetup.types";
import type { NativeProvider } from "@shared/ipc/types/personalizationGateway.types";

export const workProviders = ["claude", "codex"] as const;
export function localProvider(providers: readonly NativeProvider[], kind: WorkProvider) {
  return providers.find((entry) => entry.kind === kind && entry.instanceId === "local");
}

export async function connectWorkAccount(kind: WorkProvider, actions: WorkSetupActions) {
  const { signal, progress } = actions;
  let provider = localProvider(actions.providers, kind);
  if (!provider) {
    progress("download");
    provider = localProvider(await actions.install(kind), kind);
    signal.throwIfAborted();
    if (!provider) throw new Error("Installation failed");
  }
  progress("check");
  let view = await actions.read(provider);
  signal.throwIfAborted();
  if (view.status !== "ready" || view.account.state !== "signed-in") {
    progress("login");
    view = await actions.login(provider, view, () => !signal.aborted);
    signal.throwIfAborted();
    if (view.status !== "ready" || view.account.state !== "signed-in") throw new Error("Sign-in incomplete");
  }
  progress("models");
  const catalog = await actions.catalog(provider);
  signal.throwIfAborted();
  if (catalog.status !== "available") throw new Error("No models");
  const result = resolveProviderBinding({
    provider, catalog, locked: null, modelId: defaultNativeModelId(catalog.catalog, actions.preferred ?? null),
    policyId: catalog.catalog.policies[0]?.id ?? null, reasoning: null, subagentModel: null
  });
  if (result.status !== "ready") throw new Error("No usable model");
  const { instanceId, model } = result.binding;
  progress("save");
  await actions.save({ kind, instanceId, model });
}
