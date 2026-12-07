import { useState } from "react";
import { KeyRound, Plus, Trash2 } from "lucide-react";
import { validateExternalSecretReference } from "@shared/secrets/externalProviders";
import type {
  ExternalSecretProviderConfig,
  ExternalSecretProviderKind,
  ExternalSecretReference
} from "@shared/types/secrets/externalSecretProviders.types";
import type { ExternalSecretProvidersCardProps } from "@/components/app/types/settings.types";
import { useSettingsRuntime } from "@/components/app/hooks/useSettingsRuntime";
import { settingAnchorAttributes } from "@/components/app/logic/settingsSearch";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SettingsSwitch } from "@/components/app/panels/settings/settingsUi";
import { Select } from "@/components/ui/select";

/** Configures external secret backends (1Password CLI or host env) and maps named secret references without storing raw values in Nora. */
export function ExternalSecretProvidersCard({ workspaces }: ExternalSecretProvidersCardProps) {
  const { appSettings, updateExternalSecrets } = useSettingsRuntime();
  const { providers, references } = appSettings.externalSecrets;
  const [addingProvider, setAddingProvider] = useState(false);
  const [providerKind, setProviderKind] = useState<ExternalSecretProviderKind>("onepassword");
  const [providerLabel, setProviderLabel] = useState("1Password CLI");
  const [providerExec, setProviderExec] = useState("");
  const [addingRef, setAddingRef] = useState(false);
  const [refName, setRefName] = useState("");
  const [refPurpose, setRefPurpose] = useState("");
  const [refProviderId, setRefProviderId] = useState("");
  const [refLocator, setRefLocator] = useState("");
  const [refProjectId, setRefProjectId] = useState<string>("");
  const [error, setError] = useState<string | null>(null);

  const handleAddProvider = (): void => {
    const label = providerLabel.trim() || (providerKind === "onepassword" ? "1Password CLI" : "Host Environment");
    const nextProvider: ExternalSecretProviderConfig = {
      id: `${providerKind}-${Date.now().toString(36)}`,
      kind: providerKind,
      label,
      enabled: true,
      ...(providerExec.trim() ? { executablePath: providerExec.trim() } : {})
    };
    updateExternalSecrets({ providers: [...providers, nextProvider] });
    setAddingProvider(false);
    setProviderExec("");
  };

  const handleToggleProvider = (id: string, enabled: boolean): void => {
    updateExternalSecrets({
      providers: providers.map((entry) => (entry.id === id ? { ...entry, enabled } : entry))
    });
  };

  const handleRemoveProvider = (id: string): void => {
    updateExternalSecrets({
      providers: providers.filter((entry) => entry.id !== id),
      references: references.filter((entry) => entry.providerId !== id)
    });
  };

  const handleAddReference = (): void => {
    const targetProviderId = refProviderId || providers[0]?.id || "";
    const draft: ExternalSecretReference = {
      name: refName.trim().toUpperCase(),
      purpose: refPurpose.trim(),
      providerId: targetProviderId,
      reference: refLocator.trim(),
      projectId: refProjectId || null
    };
    const problem = validateExternalSecretReference(draft, providers);
    if (problem) {
      setError(problem);
      return;
    }
    const filtered = references.filter((entry) => !(entry.name === draft.name && entry.projectId === draft.projectId));
    updateExternalSecrets({ references: [...filtered, draft] });
    setAddingRef(false);
    setRefName("");
    setRefPurpose("");
    setRefLocator("");
    setRefProjectId("");
    setError(null);
  };

  const handleRemoveReference = (target: ExternalSecretReference): void => {
    updateExternalSecrets({
      references: references.filter((entry) => !(entry.name === target.name && entry.projectId === target.projectId))
    });
  };

  return (
    <section {...settingAnchorAttributes("External secret providers")} className="mt-10 border-t border-border/60 pt-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="flex items-center gap-2 text-sm font-medium text-foreground">
            <KeyRound className="size-4 text-muted-foreground" aria-hidden="true" />
            External secret providers
          </h3>
          <p className="mt-1 text-xs text-muted-foreground">
            Resolve secrets on demand from 1Password CLI (<code className="font-mono">op://...</code>) or host environment variables without copying raw values into Nora.
          </p>
        </div>
        {!addingProvider && (
          <Button size="sm" variant="outline" onClick={() => setAddingProvider(true)}>
            <Plus className="size-3.5" aria-hidden="true" />
            Add provider
          </Button>
        )}
      </div>

      {addingProvider && (
        <div className="mt-4 space-y-3 rounded-lg border border-border/70 bg-muted/20 p-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <label className="space-y-1 text-xs">
              <span className="font-medium text-foreground">Backend</span>
              <Select
                value={providerKind}
                onChange={(event) => {
                  const next = event.target.value as ExternalSecretProviderKind;
                  setProviderKind(next);
                  setProviderLabel(next === "onepassword" ? "1Password CLI" : "Host Environment");
                }}
              >
                <option value="onepassword">1Password CLI (op)</option>
                <option value="env">Host Environment</option>
              </Select>
            </label>
            <label className="space-y-1 text-xs">
              <span className="font-medium text-foreground">Label</span>
              <Input value={providerLabel} onChange={(event) => setProviderLabel(event.target.value)} />
            </label>
            {providerKind === "onepassword" && (
              <label className="space-y-1 text-xs">
                <span className="font-medium text-foreground">op binary path (optional)</span>
                <Input value={providerExec} placeholder="op" onChange={(event) => setProviderExec(event.target.value)} />
              </label>
            )}
          </div>
          <div className="flex justify-end gap-2">
            <Button size="sm" variant="ghost" onClick={() => setAddingProvider(false)}>Cancel</Button>
            <Button size="sm" onClick={handleAddProvider}>Add provider</Button>
          </div>
        </div>
      )}

      {providers.length > 0 && (
        <ul className="mt-4 divide-y divide-border/60 rounded-md border border-border/60" aria-label="Configured external secret providers">
          {providers.map((provider) => (
            <li key={provider.id} className="flex items-center justify-between gap-3 px-3 py-2.5 text-sm">
              <div className="min-w-0">
                <span className="font-medium text-foreground">{provider.label}</span>
                <span className="ml-2 rounded bg-muted px-1.5 py-0.5 text-[11px] text-muted-foreground">
                  {provider.kind === "onepassword" ? "1Password CLI" : "Host env"}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <SettingsSwitch checked={provider.enabled} onChange={(checked) => handleToggleProvider(provider.id, checked)} accessibleName={`Enable ${provider.label}`} />
                <Button size="icon" variant="ghost" className="size-7 text-muted-foreground hover:text-destructive" aria-label={`Remove ${provider.label}`} onClick={() => handleRemoveProvider(provider.id)}>
                  <Trash2 className="size-3.5" aria-hidden="true" />
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}

      {providers.length > 0 && (
        <div className="mt-6">
          <div className="flex items-center justify-between gap-3">
            <h4 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Mapped secret references</h4>
            {!addingRef && (
              <Button size="sm" variant="outline" onClick={() => { setRefProviderId(providers[0]?.id ?? ""); setAddingRef(true); setError(null); }}>
                <Plus className="size-3.5" aria-hidden="true" />
                Map secret
              </Button>
            )}
          </div>

          {addingRef && (
            <div className="mt-3 space-y-3 rounded-lg border border-border/70 bg-muted/20 p-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="space-y-1 text-xs">
                  <span className="font-medium text-foreground">Secret name</span>
                  <Input value={refName} placeholder="GITHUB_TOKEN" onChange={(event) => setRefName(event.target.value)} />
                </label>
                <label className="space-y-1 text-xs">
                  <span className="font-medium text-foreground">Provider</span>
                  <Select value={refProviderId || providers[0]?.id || ""} onChange={(event) => setRefProviderId(event.target.value)}>
                    {providers.map((entry) => (
                      <option key={entry.id} value={entry.id}>{entry.label}</option>
                    ))}
                  </Select>
                </label>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="space-y-1 text-xs">
                  <span className="font-medium text-foreground">Reference</span>
                  <Input
                    value={refLocator}
                    placeholder={providers.find((entry) => entry.id === (refProviderId || providers[0]?.id))?.kind === "env" ? "HOST_GITHUB_TOKEN" : "op://Private/GitHub/token"}
                    onChange={(event) => setRefLocator(event.target.value)}
                  />
                </label>
                <label className="space-y-1 text-xs">
                  <span className="font-medium text-foreground">Scope</span>
                  <Select value={refProjectId} onChange={(event) => setRefProjectId(event.target.value)}>
                    <option value="">Everywhere</option>
                    {workspaces.map((ws) => (
                      <option key={ws.id} value={ws.id}>{ws.name}</option>
                    ))}
                  </Select>
                </label>
              </div>
              <label className="block space-y-1 text-xs">
                <span className="font-medium text-foreground">What it is for (optional)</span>
                <Input value={refPurpose} placeholder="GitHub CLI and PR workflows" onChange={(event) => setRefPurpose(event.target.value)} />
              </label>
              {error && <p role="alert" className="text-xs text-destructive">{error}</p>}
              <div className="flex justify-end gap-2">
                <Button size="sm" variant="ghost" onClick={() => { setAddingRef(false); setError(null); }}>Cancel</Button>
                <Button size="sm" onClick={handleAddReference}>Save reference</Button>
              </div>
            </div>
          )}

          {references.length > 0 && (
            <ul className="mt-3 divide-y divide-border/60 rounded-md border border-border/60" aria-label="Mapped external secret references">
              {references.map((entry) => {
                const providerName = providers.find((provider) => provider.id === entry.providerId)?.label ?? "External";
                return (
                  <li key={`${entry.name}:${entry.projectId ?? "all"}`} className="flex items-center justify-between gap-3 px-3 py-2 text-xs">
                    <div className="min-w-0">
                      <span className="font-mono font-medium text-foreground">{entry.name}</span>
                      <span className="mx-1.5 text-muted-foreground">→</span>
                      <span className="font-mono text-muted-foreground">{entry.reference}</span>
                      <span className="ml-2 text-muted-foreground">({providerName})</span>
                    </div>
                    <Button size="icon" variant="ghost" className="size-7 text-muted-foreground hover:text-destructive" aria-label={`Remove ${entry.name}`} onClick={() => handleRemoveReference(entry)}>
                      <Trash2 className="size-3.5" aria-hidden="true" />
                    </Button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}
