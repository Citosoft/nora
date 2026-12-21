import { modelName } from "@shared/providers/modelName";
import { useMemo, useState } from "react";
import { useEnabledNativeProviders } from "@/components/app/hooks/useEnabledNativeProviders";
import { useNativeModelCatalog } from "@/components/app/hooks/useNativeModelCatalog";
import { useNativeRuntimePorts } from "@/components/app/hooks/useNativeRuntimePorts";
import { useOpenProviderSettings } from "@/components/app/hooks/useOpenProviderSettings";
import { checkoutModelCatalog, nativeProviderKey } from "@/components/app/logic/modelCatalogStore";
import { ProviderSelect } from "@/components/app/shared/ProviderSelect";
import type { ProviderModelFieldsProps } from "@/components/app/types/modelPicker.types";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { ProviderOptionLabel } from "./ProviderOptionLabel";

export function ProviderModelFields({ workspace, value, onChange, labels, suggestProvider = false, disabled = false, error = null, unsupportedReason, providerKinds, layout = "stacked" }: ProviderModelFieldsProps) {
  const { boot, store } = useNativeRuntimePorts();
  const openProviderSettings = useOpenProviderSettings();
  const providers = useEnabledNativeProviders(providerKinds);
  const savedKey = value ? nativeProviderKey(value) : "";
  const [providerKey, setProviderKey] = useState(() => {
    if (savedKey || !suggestProvider) return savedKey;
    const preferred = boot.personalization.threadModel;
    const suggested = providers.find((entry) => preferred && nativeProviderKey(entry) === nativeProviderKey(preferred))
      ?? (providers.length === 1 ? providers[0] : null);
    return suggested ? nativeProviderKey(suggested) : "";
  });
  const catalogs = useMemo(() => checkoutModelCatalog({ client: store.client, workspace }), [store.client, workspace]);
  const provider = providers.find((entry) => nativeProviderKey(entry) === providerKey) ?? null;
  const catalog = useNativeModelCatalog(catalogs, provider);
  const models = catalog.status === "available" ? catalog.catalog.models : [];
  const connection = catalog.status === "available" ? catalog.catalog.connection : undefined;
  const unsupported = catalog.status === "available" ? unsupportedReason?.(catalog.catalog) ?? null : null;
  const modelId = value && savedKey === providerKey ? value.model : "";
  const status = !provider ? null : unsupported ?? (catalog.status === "unavailable" ? catalog.failure.message
    : catalog.status === "available" && !models.length ? "This provider has no available models."
    : catalog.status === "available" && !modelId ? "Choose a model." : null);
  if (provider && (catalog.status === "idle" || catalog.status === "loading")) {
    return <div aria-busy="true" className="min-h-9"><p role="status" className="text-sm text-muted-foreground">Loading provider and model options…</p></div>;
  }
  if (!providers.length && !value) return <div className="flex flex-wrap items-center justify-between gap-2">
    <p role="status" className="text-sm text-muted-foreground">
      {boot.providers.length ? "No providers are enabled." : "No providers are available."}
    </p>
    {openProviderSettings && <Button type="button" size="sm" variant="outline" className="h-7 text-xs" onClick={openProviderSettings}>Open Providers</Button>}
  </div>;
  const showModelSelect = Boolean(provider && catalog.status === "available" && !unsupported && models.length > 0);
  return <div className="space-y-2">
    <div className={layout === "inline" && showModelSelect ? "grid grid-cols-2 gap-2" : "space-y-2"}>
      <ProviderSelect ariaLabel={labels.provider} value={providerKey} disabled={disabled} catalogs={catalogs}
        {...(providerKinds ? { providerKinds } : {})}
        {...(labels.clear ? { clearLabel: labels.clear } : {})}
        unavailable={value ? { key: savedKey, kind: value.kind, label: `${value.kind} (unavailable)` } : null}
        onChange={(next) => {
          setProviderKey(next ? nativeProviderKey(next) : "");
          if (!next) onChange(null);
        }} />
      {showModelSelect && provider && <Select aria-label={labels.model} className="w-full" value={modelId} disabled={disabled}
        onChange={(event) => { if (event.target.value) onChange({ kind: provider.kind, instanceId: provider.instanceId, model: event.target.value }); }}>
        <option value="" disabled>Choose a model</option>
        {models.map((model) => <option key={model.id} value={model.id}><ProviderOptionLabel kind={provider.kind} label={model.name || model.id} connection={connection} /></option>)}
        {modelId && !models.some((model) => model.id === modelId) && <option value={modelId}><ProviderOptionLabel kind={provider.kind} label={`${modelName(modelId, provider.kind)} (unavailable)`} connection={connection} /></option>}
      </Select>}
    </div>
    {(error ?? status) && <div className="flex flex-wrap items-center justify-between gap-2">
      <p role={error ? "alert" : "status"} className={`min-w-0 flex-1 text-xs ${error ? "text-destructive" : "text-muted-foreground"}`}>{error ?? status}</p>
      {catalog.status === "unavailable" && openProviderSettings && (
        <Button type="button" size="sm" variant="outline" className="h-7 shrink-0 text-xs" onClick={openProviderSettings}>Open Providers</Button>
      )}
    </div>}
  </div>;
}
