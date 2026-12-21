import { useEnabledNativeProviders } from "@/components/app/hooks/useEnabledNativeProviders";
import { nativeProviderKey } from "@/components/app/logic/modelCatalogStore";
import { getKnownProviderConnection } from "@/components/app/logic/providerConnectionStore";
import { ProviderOptionLabel } from "@/components/app/panels/settings/ProviderOptionLabel";
import type { ProviderSelectProps } from "@/components/app/types/modelPicker.types";
import { Select } from "@/components/ui/select";

/**
 * Shared provider dropdown that always lists only providers enabled in Settings → Providers,
 * while preserving an optional `(unavailable)` / `(disabled)` fallback for an already-saved value.
 */
export function ProviderSelect({
  value,
  onChange,
  ariaLabel,
  providerKinds,
  catalogs = null,
  clearLabel,
  placeholder = "Choose a provider",
  unavailable = null,
  disabled = false,
  className = "w-full"
}: ProviderSelectProps) {
  const providers = useEnabledNativeProviders(providerKinds);
  const showUnavailable = Boolean(unavailable && unavailable.key && !providers.some((entry) => nativeProviderKey(entry) === unavailable.key));
  return <Select aria-label={ariaLabel} className={className} value={value} disabled={disabled}
    onChange={(event) => {
      const next = event.target.value;
      if (!next) { onChange(null); return; }
      const selected = providers.find((entry) => nativeProviderKey(entry) === next) ?? null;
      if (selected) onChange(selected);
    }}>
    {clearLabel ? <option value="">{clearLabel}</option> : placeholder ? <option value="" disabled>{placeholder}</option> : null}
    {providers.map((entry) => {
      const key = nativeProviderKey(entry);
      const cached = catalogs?.get(key);
      const connection = cached?.status === "available"
        ? cached.catalog.connection
        : getKnownProviderConnection(entry.kind, entry.instanceId);
      return <option key={key} value={key}>
        <ProviderOptionLabel kind={entry.kind} label={entry.label} connection={connection} />
      </option>;
    })}
    {showUnavailable && unavailable ? (
      <option value={unavailable.key}><ProviderOptionLabel kind={unavailable.kind} label={unavailable.label} /></option>
    ) : null}
  </Select>;
}
