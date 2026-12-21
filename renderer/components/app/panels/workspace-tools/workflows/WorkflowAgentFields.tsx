import { modelName } from "@shared/providers/modelName";
import { useEnabledNativeProviders } from "@/components/app/hooks/useEnabledNativeProviders";
import { nativeProviderKey } from "@/components/app/logic/modelCatalogStore";
import { Field } from "@/components/app/shared/Field";
import { ProviderSelect } from "@/components/app/shared/ProviderSelect";
import type { WorkflowAgentFieldsProps } from "@/components/app/types/workflowSurface.types";
import { Select } from "@/components/ui/select";
import { matchProviderInstance, PERSONAL_PROFILE_ID } from "@shared/providers/providerInstances";
import { isProviderKind } from "@shared/providers/providerKinds";
import { ProviderOptionLabel } from "../../settings/ProviderOptionLabel";
import { WorkflowModelSelect } from "./WorkflowModelSelect";

/** Agent and model for one workflow role; switching agent resets the model to that agent's default. */
export function WorkflowAgentFields({ tools, providers, catalogs, value, onChange }: WorkflowAgentFieldsProps) {
  const enabledProviders = useEnabledNativeProviders();
  const available = enabledProviders.filter((entry) => tools.some((tool) => tool.id === entry.kind));
  const provider = matchProviderInstance(available, value.toolId, value.instanceId)
    ?? matchProviderInstance(providers, value.toolId, value.instanceId);
  const selectedKey = provider
    ? nativeProviderKey(provider)
    : isProviderKind(value.toolId)
      ? nativeProviderKey({ kind: value.toolId, instanceId: value.instanceId ?? PERSONAL_PROFILE_ID })
      : "";
  const fixedModelNote = !provider || !catalogs ? "Models aren't available right now. The thread will use its runtime's default model." : null;
  return <div className="grid gap-4 sm:grid-cols-2">
    <Field label="Agent">
      <ProviderSelect ariaLabel="Agent" value={selectedKey} placeholder=""
        unavailable={selectedKey ? { key: selectedKey, kind: value.toolId, label: `${provider?.label ?? value.toolId} (disabled)` } : null}
        onChange={(selected) => {
          if (selected) onChange({ toolId: selected.kind, instanceId: selected.instanceId, model: null });
        }} />
    </Field>
    <div className="grid content-start gap-2 text-sm font-medium text-foreground">
      <span>Model</span>
      {provider && catalogs
        ? <WorkflowModelSelect provider={provider} catalogs={catalogs} toolId={value.toolId} model={value.model}
          onChange={(model) => onChange({ toolId: value.toolId, instanceId: provider.instanceId, model })} />
        : <>
          <Select aria-label="Model" className="w-full" value={value.model ?? ""} disabled={!value.model}
            onChange={(event) => onChange({ toolId: value.toolId, instanceId: value.instanceId, model: event.target.value || null })}>
            <option value=""><ProviderOptionLabel kind={value.toolId} label="Agent default" /></option>
            {value.model ? <option value={value.model}><ProviderOptionLabel kind={value.toolId} label={modelName(value.model, value.toolId)} /></option> : null}
          </Select>
          {fixedModelNote ? <p className="text-xs font-normal text-muted-foreground">{fixedModelNote}</p> : null}
        </>}
    </div>
  </div>;
}
