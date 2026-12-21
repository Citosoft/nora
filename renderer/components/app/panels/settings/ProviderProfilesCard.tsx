import { useState } from "react";
import { Check, Pencil, Plus, Trash2 } from "lucide-react";
import {
  formatEnvLines,
  parseEnvLines,
  PERSONAL_PROFILE_LABEL,
  slugifyProviderProfileId,
  validateProviderProfile
} from "@shared/providers/providerInstances";
import type { ProviderLoginMethod } from "@shared/types/provider/account.types";
import type { ProviderKind } from "@shared/types/provider/providerKind.types";
import type { ProviderProfileConfig } from "@shared/types/providers/providerInstances.types";
import { providerInstanceAccountKey, useProviderInstanceAccounts } from "@/components/app/hooks/useProviderInstanceAccounts";
import { useSettingsRuntime } from "@/components/app/hooks/useSettingsRuntime";
import { settingAnchorAttributes } from "@/components/app/logic/settingsSearch";
import { ProviderAccountStatus } from "@/components/app/panels/settings/ProviderAccountStatus";
import { AgentToolIcon } from "@/components/app/shared/Tooling";
import { getKnownProviderConnection } from "@/components/app/logic/providerConnectionStore";
import type { ProviderProfilesCardProps } from "@/components/app/types/settings.types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

const NO_LOGIN_METHODS: readonly ProviderLoginMethod[] = [];

/** Global account profiles (e.g. Work, Client) grouping isolated logins and env overrides across installed providers. */
export function ProviderProfilesCard({ installedProviderKinds, onChanged }: ProviderProfilesCardProps) {
  const { appSettings, updateProviderProfiles } = useSettingsRuntime();
  const instanceAccounts = useProviderInstanceAccounts();
  const profiles = appSettings.providerProfiles;
  const [editingId, setEditingId] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [label, setLabel] = useState("");
  const [profileId, setProfileId] = useState("");
  const [profileIdTouched, setProfileIdTouched] = useState(false);
  const [selectedProviders, setSelectedProviders] = useState<ProviderKind[]>([...installedProviderKinds]);
  const [envText, setEnvText] = useState("");
  const [secretEnvText, setSecretEnvText] = useState("");
  const [error, setError] = useState<string | null>(null);

  const resetForm = (): void => {
    setAdding(false);
    setEditingId(null);
    setLabel("");
    setProfileId("");
    setProfileIdTouched(false);
    setSelectedProviders([...installedProviderKinds]);
    setEnvText("");
    setSecretEnvText("");
    setError(null);
  };

  const openEdit = (profile: ProviderProfileConfig): void => {
    setAdding(false);
    setEditingId(profile.id);
    setLabel(profile.label);
    setProfileId(profile.id);
    setProfileIdTouched(true);
    setSelectedProviders(profile.providers.length ? [...profile.providers] : [...installedProviderKinds]);
    setEnvText(formatEnvLines(profile.env));
    setSecretEnvText(formatEnvLines(profile.secretEnv));
    setError(null);
  };

  const toggleProvider = (kind: ProviderKind): void => {
    setSelectedProviders((current) =>
      current.includes(kind) ? current.filter((entry) => entry !== kind) : [...current, kind]
    );
  };

  const handleSave = async (): Promise<void> => {
    const id = (profileId.trim() || slugifyProviderProfileId(label)).toLowerCase();
    const secretEnv = parseEnvLines(secretEnvText);
    const providers = selectedProviders.length === installedProviderKinds.length ? [] : selectedProviders;
    const draft: ProviderProfileConfig = {
      id,
      label: label.trim(),
      providers,
      env: parseEnvLines(envText),
      ...(Object.keys(secretEnv).length ? { secretEnv } : {})
    };
    const problem = validateProviderProfile(draft, profiles, editingId ?? undefined);
    if (problem) {
      setError(problem);
      return;
    }
    const next = editingId
      ? profiles.map((entry) => (entry.id === editingId ? draft : entry))
      : [...profiles, draft];
    await updateProviderProfiles(next);
    onChanged?.();
    resetForm();
  };

  const handleDelete = async (targetId: string): Promise<void> => {
    await updateProviderProfiles(profiles.filter((entry) => entry.id !== targetId));
    onChanged?.();
  };

  return (
    <section {...settingAnchorAttributes("Provider profiles")} className="mt-4 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-sm font-medium text-foreground">Account profiles</h3>
          <p className="mt-1 text-xs text-muted-foreground">
            Your default logins live under <strong>{PERSONAL_PROFILE_LABEL}</strong>. Create a profile (such as Work) once, sign into its subscriptions below, and switch profiles directly in the model picker.
          </p>
        </div>
        {!adding && !editingId && (
          <Button size="sm" variant="outline" onClick={() => { resetForm(); setAdding(true); }}>
            <Plus className="size-3.5" aria-hidden="true" />
            Add profile
          </Button>
        )}
      </div>

      {(adding || editingId) && (
        <div className="space-y-3 rounded-lg border border-border/70 bg-muted/20 p-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="space-y-1 text-xs">
              <span className="font-medium text-foreground">Profile name</span>
              <Input
                value={label}
                placeholder="Work"
                onChange={(event) => {
                  const nextLabel = event.target.value;
                  setLabel(nextLabel);
                  if (!editingId && !profileIdTouched) {
                    setProfileId(nextLabel.trim() ? slugifyProviderProfileId(nextLabel) : "");
                  }
                }}
              />
            </label>
            <label className="space-y-1 text-xs">
              <span className="font-medium text-foreground">Profile ID</span>
              <Input
                value={profileId}
                disabled={Boolean(editingId)}
                placeholder="work"
                onChange={(event) => {
                  setProfileIdTouched(true);
                  setProfileId(event.target.value.toLowerCase());
                }}
              />
            </label>
          </div>
          {installedProviderKinds.length > 0 && (
            <div className="space-y-1.5 text-xs">
              <span className="font-medium text-foreground">Included providers</span>
              <div className="flex flex-wrap gap-1.5">
                {installedProviderKinds.map((kind) => {
                  const active = selectedProviders.includes(kind);
                  return (
                    <button
                      key={kind}
                      type="button"
                      aria-pressed={active}
                      onClick={() => toggleProvider(kind)}
                      className={cn(
                        "inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs transition",
                        active
                          ? "border-emerald-500/50 bg-emerald-500/10 text-foreground"
                          : "border-border/60 bg-background text-muted-foreground opacity-60 hover:opacity-100 hover:text-foreground"
                      )}
                    >
                      <AgentToolIcon toolId={kind} label="" className="size-3.5" />
                      <span className="capitalize">{kind}</span>
                      {active && <Check className="size-3.5 text-emerald-500" aria-hidden="true" />}
                    </button>
                  );
                })}
              </div>
              <p className="text-[11px] text-muted-foreground">
                Claude and Codex automatically get isolated login folders per profile so you can sign into separate subscriptions without touching your terminal.
              </p>
            </div>
          )}
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="space-y-1 text-xs">
              <span className="font-medium text-foreground">Environment variables (optional, KEY=VALUE)</span>
              <Textarea rows={2} value={envText} placeholder="ANTHROPIC_BASE_URL=https://..." onChange={(event) => setEnvText(event.target.value)} />
            </label>
            <label className="space-y-1 text-xs">
              <span className="font-medium text-foreground">Secret bindings (optional, ENV_VAR=SECRET_NAME)</span>
              <Textarea rows={2} value={secretEnvText} placeholder="ANTHROPIC_API_KEY=WORK_ANTHROPIC_KEY" onChange={(event) => setSecretEnvText(event.target.value)} />
            </label>
          </div>
          {error && <p role="alert" className="text-xs text-destructive">{error}</p>}
          <div className="flex justify-end gap-2">
            <Button size="sm" variant="ghost" onClick={resetForm}>Cancel</Button>
            <Button size="sm" onClick={() => void handleSave()}>{editingId ? "Save changes" : "Create profile"}</Button>
          </div>
        </div>
      )}

      {profiles.length > 0 ? (
        <div className="space-y-3" aria-label="Configured provider profiles">
          {profiles.map((profile) => {
            const profileProviders = profile.providers.length > 0
              ? profile.providers.filter((kind) => installedProviderKinds.includes(kind))
              : installedProviderKinds;
            const envCount = Object.keys(profile.env).length + Object.keys(profile.secretEnv ?? {}).length;
            return (
              <div key={profile.id} className="rounded-lg border border-border/60 bg-card/40">
                <div className="flex items-center justify-between gap-3 border-b border-border/60 px-3.5 py-2.5">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="truncate text-sm font-medium text-foreground">{profile.label}</span>
                      <span className="rounded bg-muted px-1.5 py-0.5 font-mono text-[11px] text-muted-foreground">{profile.id}</span>
                    </div>
                    {envCount > 0 && (
                      <p className="text-xs text-muted-foreground">{envCount} shared env {envCount === 1 ? "override" : "overrides"}</p>
                    )}
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <Button size="icon" variant="ghost" className="size-7" aria-label={`Edit ${profile.label}`} onClick={() => openEdit(profile)}>
                      <Pencil className="size-3.5" aria-hidden="true" />
                    </Button>
                    <Button size="icon" variant="ghost" className="size-7 text-muted-foreground hover:text-destructive" aria-label={`Delete ${profile.label}`} onClick={() => void handleDelete(profile.id)}>
                      <Trash2 className="size-3.5" aria-hidden="true" />
                    </Button>
                  </div>
                </div>
                {profileProviders.length > 0 ? (
                  <ul className="divide-y divide-border/50">
                    {profileProviders.map((kind) => {
                      const key = providerInstanceAccountKey(kind, profile.id);
                      const accountView = instanceAccounts.views.get(key);
                      const methods = instanceAccounts.loginMethods.get(key) ?? NO_LOGIN_METHODS;
                      const connection = accountView?.status === "ready" ? accountView.connection : getKnownProviderConnection(kind, profile.id);
                      return (
                        <li key={key} className="flex flex-col gap-1.5 px-3.5 py-2.5">
                          <div className="flex items-center gap-2 text-xs font-medium text-foreground">
                            <AgentToolIcon connection={connection} toolId={kind} label="" className="size-4 shrink-0" />
                            <span className="capitalize">{kind}</span>
                          </div>
                          {accountView && (
                            <div className="pl-6">
                              <ProviderAccountStatus
                                providerLabel={`${kind} (${profile.label})`}
                                view={accountView}
                                loginMethods={methods}
                                onSignIn={(methodId) => void instanceAccounts.signIn(kind, profile.id, methodId)}
                              />
                            </div>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                ) : (
                  <p className="px-3.5 py-3 text-xs text-muted-foreground">No installed providers selected for this profile.</p>
                )}
              </div>
            );
          })}
        </div>
      ) : !adding ? (
        <p className="text-xs text-muted-foreground">
          No extra profiles yet. Your installed providers currently run under <strong>{PERSONAL_PROFILE_LABEL}</strong>.
        </p>
      ) : null}
    </section>
  );
}
