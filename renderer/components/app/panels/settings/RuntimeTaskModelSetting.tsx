import { modelName } from "@shared/providers/modelName";
import { runtimeTextDefaultModel } from "@shared/ai/settings";
import { useMemo } from "react";
import { useKnownProviderConnection } from "@/components/app/hooks/useKnownProviderConnection";
import { useNativeModelCatalog } from "@/components/app/hooks/useNativeModelCatalog";
import { useNativeRuntimePorts } from "@/components/app/hooks/useNativeRuntimePorts";
import { useSettingsRuntime } from "@/components/app/hooks/useSettingsRuntime";
import { useThreadCenterPorts } from "@/components/app/hooks/useThreadCenterPorts";
import { checkoutModelCatalog } from "@/components/app/logic/modelCatalogStore";
import { SettingRow } from "@/components/app/panels/settings/settingsUi";
import { Select } from "@/components/ui/select";
import { ProviderOptionLabel } from "./ProviderOptionLabel";
import type { RuntimeTaskModelFieldsProps, RuntimeTaskModelSelectProps, RuntimeTaskModelSettingProps } from "@/components/app/types/modelPicker.types";

const ACP_AGENT_DEFAULT_MODEL = "agent-default";

/** Which of the runtime's own models simple tasks use; the list comes from the same catalog as the thread model picker. */
export function RuntimeTaskModelSetting({ title, description, ...props }: RuntimeTaskModelSettingProps) {
  const { boot } = useNativeRuntimePorts();
  const { agentCatalog } = useSettingsRuntime();
  const { state } = useThreadCenterPorts();
  const workspace = boot.workspaces.find((entry) => entry.id === state.layout.focusedWorkspaceId) ?? boot.workspaces[0] ?? null;
  const native = boot.providers.find((entry) => entry.kind === props.provider && entry.instanceId === "local")
    ?? boot.providers.find((entry) => entry.kind === props.provider)
    ?? null;
  const label = native?.label
    ?? agentCatalog.find((entry) => entry.id === props.provider)?.label
    ?? (props.provider === "codex" ? "Codex" : props.provider === "claude" ? "Claude" : props.provider);
  const status = !native ? `${label} is not installed or signed in, so its models cannot be listed.`
    : !workspace ? "Add a workspace to list this runtime's models." : null;
  return <SettingRow title={title}
    description={`${description} Uses the installed ${label} runtime and its existing sign-in; no API key is needed in Nora, and requests run separately from your coding threads.`}
    control={native && workspace ? <RuntimeTaskModelFields {...props} label={label} native={native} workspace={workspace.workspace} />
      : <div className="space-y-2"><ModelSelect provider={props.provider} label={label} value={props.value} onChange={props.onChange} />
        {status && <p role="status" className="text-xs text-muted-foreground">{status}</p>}</div>} />;
}

function RuntimeTaskModelFields({ provider, label, value, onChange, native, workspace }: RuntimeTaskModelFieldsProps) {
  const { store } = useNativeRuntimePorts();
  const knownConnection = useKnownProviderConnection(provider, native.instanceId);
  const catalogs = useMemo(() => checkoutModelCatalog({ client: store.client, workspace }), [store.client, workspace]);
  const catalog = useNativeModelCatalog(catalogs, native);
  const models = catalog.status === "available"
    ? catalog.catalog.models.filter((model) => model.id !== ACP_AGENT_DEFAULT_MODEL)
    : [];
  const connection = (catalog.status === "available" ? catalog.catalog.connection : undefined) ?? knownConnection;
  const status = catalog.status === "idle" || catalog.status === "loading" ? "Loading models…"
    : catalog.status === "unavailable" ? catalog.failure.message : null;
  return <div className="space-y-2">
    <ModelSelect provider={provider} label={label} value={value} onChange={onChange} models={models} connection={connection} />
    {status && <p role="status" className="text-xs text-muted-foreground">{status}</p>}
  </div>;
}

function ModelSelect({ provider, label, value, onChange, models = [], connection }: RuntimeTaskModelSelectProps) {
  const defaultLabel = runtimeTextDefaultModel(provider).label;
  return <Select aria-label={`${label} model for simple tasks`} className="w-full" value={value ?? ""}
    onChange={(event) => onChange(event.target.value || null)}>
    <option value=""><ProviderOptionLabel kind={provider} label={`${defaultLabel} (default)`} connection={connection} /></option>
    {models.map((model) => <option key={model.id} value={model.id}><ProviderOptionLabel kind={provider} label={model.name || model.id} connection={connection} /></option>)}
    {value && !models.some((model) => model.id === value) && <option value={value}><ProviderOptionLabel kind={provider} label={`${modelName(value, provider)} (not listed)`} connection={connection} /></option>}
  </Select>;
}
