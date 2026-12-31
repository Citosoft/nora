import { useMemo } from "react";
import { useNativeModelCatalog } from "@/components/app/hooks/useNativeModelCatalog";
import { useNativeRuntimePorts } from "@/components/app/hooks/useNativeRuntimePorts";
import { checkoutModelCatalog } from "@/components/app/logic/modelCatalogStore";
import type { BotPermissionPolicyFieldProps } from "@/components/app/types/botEditor.types";
import { Select } from "@/components/ui/select";
import { defaultBotPermissionPolicy } from "@shared/bots/permissionPolicy";
import { matchProviderInstance } from "@shared/providers/providerInstances";

export function BotPermissionPolicyField(props: BotPermissionPolicyFieldProps) {
  const { workspace, value, disabled, onChange } = props;
  const { boot, store } = useNativeRuntimePorts();
  const nora = props.target === "nora";
  const provider = nora ? props.provider : props.model && matchProviderInstance(boot.providers, props.model.kind, props.model.instanceId);
  const catalogs = useMemo(() => checkoutModelCatalog({ client: store.client, workspace }), [store.client, workspace]);
  const catalog = useNativeModelCatalog(catalogs, provider);
  const policies = catalog.status === "available" ? catalog.catalog.policies : [];
  const defaultPolicy = nora ? policies[0] : defaultBotPermissionPolicy(policies, props.access ?? "write");
  const selected = value ? policies.find(policy => policy.id === value) : defaultPolicy;
  const defaultLabel = nora ? "Provider default" : "Automatic";
  const defaultOption = defaultPolicy ? `${defaultLabel} (${defaultPolicy.label})` : nora ? defaultLabel : "Automatic (provider default)";
  const loading = catalog.status === "loading" || catalog.status === "idle";
  const stale = value !== null && !selected;
  const unavailable = nora ? !policies.length && !value : catalog.status === "loading";
  let description = selected?.description;
  if (!provider) description = "Choose a provider and model in General to configure approval policies.";
  else if (!nora) description ??= "Bots run automatically by default unless you pick a stricter approval mode.";
  else if (loading) description = "Loading approval modes…";
  else if (catalog.status === "unavailable") description = catalog.failure.message;
  else if (!policies.length) description = "This provider offers no approval modes.";
  else if (stale) description = "The saved mode is unavailable. Nora will use the provider default.";

  return <div className="space-y-1.5 text-xs">
    {!nora && <span className="block font-medium text-foreground">Approval mode</span>}
    <Select
      aria-label={nora ? "Nora’s approval mode" : "Approval mode"}
      className="w-full"
      value={value ?? ""}
      disabled={disabled || !provider || unavailable}
      onChange={(event) => onChange(event.target.value || null)}
    >
      <option value="">{defaultOption}</option>
      {policies.map(policy => <option key={policy.id} value={policy.id}>{policy.label}</option>)}
      {stale && <option value={value} disabled={nora}>{nora && defaultPolicy ? `${defaultPolicy.label} (fallback)` : `${value} (saved)`}</option>}
    </Select>
    {description && <p className="text-muted-foreground">{description}</p>}
  </div>;
}
