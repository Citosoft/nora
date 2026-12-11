import { useMemo } from "react";
import { useNativeModelCatalog } from "@/components/app/hooks/useNativeModelCatalog";
import { useNativeRuntimePorts } from "@/components/app/hooks/useNativeRuntimePorts";
import { checkoutModelCatalog } from "@/components/app/logic/modelCatalogStore";
import type { BotPermissionPolicyFieldProps } from "@/components/app/types/botEditor.types";
import { Select } from "@/components/ui/select";
import { defaultBotPermissionPolicy } from "@shared/bots/permissionPolicy";
import { matchProviderInstance } from "@shared/providers/providerInstances";

/** Lets a bot override its default automatic permission policy with any policy offered by its provider. */
export function BotPermissionPolicyField({ workspace, model, access, value, disabled, onChange }: BotPermissionPolicyFieldProps) {
  const { boot, store } = useNativeRuntimePorts();
  const provider = model ? matchProviderInstance(boot.providers, model.kind, model.instanceId) : null;
  const workspaceKey = JSON.stringify(workspace);
  const catalogs = useMemo(() => checkoutModelCatalog({ client: store.client, workspace }), [store.client, workspaceKey]);
  const catalog = useNativeModelCatalog(catalogs, provider);
  const policies = catalog.status === "available" ? catalog.catalog.policies : [];
  const defaultPolicy = defaultBotPermissionPolicy(policies, access ?? "write");
  const selectedPolicy = value ? policies.find((policy) => policy.id === value) ?? null : defaultPolicy;

  return <div className="space-y-1.5 text-xs">
    <span className="block font-medium text-foreground">Approval mode</span>
    <Select
      aria-label="Approval mode"
      className="w-full"
      value={value ?? ""}
      disabled={disabled || !provider || catalog.status === "loading"}
      onChange={(event) => onChange(event.target.value || null)}
    >
      <option value="">{defaultPolicy ? `Automatic (${defaultPolicy.label})` : "Automatic (provider default)"}</option>
      {policies.map((policy) => <option key={policy.id} value={policy.id}>{policy.label}</option>)}
      {value && !policies.some((policy) => policy.id === value) ? <option value={value}>{value} (saved)</option> : null}
    </Select>
    <p className="text-muted-foreground">
      {!provider
        ? "Choose a provider and model in General to configure approval policies."
        : selectedPolicy?.description ?? "Bots run automatically by default unless you pick a stricter approval mode."}
    </p>
  </div>;
}
