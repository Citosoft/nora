import { useEffect, useState } from "react";
import { obsidianClient } from "@/components/app/clients/obsidianClient";
import { useNativeRuntimePorts } from "@/components/app/hooks/useNativeRuntimePorts";
import { useSettingsRuntime } from "@/components/app/hooks/useSettingsRuntime";
import { readIpcErrorMessage } from "@/components/app/logic/ipcErrorMessage";
import { settingAnchorAttributes } from "@/components/app/logic/settingsSearch";
import { SettingRow, SettingsSectionHeader, ToggleButton } from "@/components/app/panels/settings/settingsUi";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import type { DiscoveredObsidianVault } from "@shared/types/obsidian/obsidian.types";
import type { ObsidianVaultConfig, ObsidianWorkspaceBinding } from "@shared/types/obsidian/settings.types";
import { BookOpen, Check, FolderPlus, LoaderCircle, RefreshCw, Star, Trash2 } from "lucide-react";
import { ObsidianWorkspaceBindingCard } from "./ObsidianWorkspaceBindingCard";

export function ObsidianSettingsSection() {
  const { appSettings, updateObsidian } = useSettingsRuntime();
  const { boot } = useNativeRuntimePorts();
  const obsidian = appSettings.obsidian;

  const [discovered, setDiscovered] = useState<DiscoveredObsidianVault[]>([]);
  const [discovering, setDiscovering] = useState(false);
  const [pickingFolder, setPickingFolder] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedWorkspaceId, setSelectedWorkspaceId] = useState<string>(boot.workspaces[0]?.id ?? "");

  useEffect(() => {
    if (!selectedWorkspaceId && boot.workspaces[0]?.id) {
      setSelectedWorkspaceId(boot.workspaces[0].id);
    }
  }, [boot.workspaces, selectedWorkspaceId]);

  const discoverVaults = async () => {
    const client = obsidianClient();
    if (!client) return;
    setDiscovering(true);
    setError(null);
    try {
      const found = await client.discoverVaults();
      setDiscovered(found);
      if (found.length === 0) {
        setError("No Obsidian vaults were found in Obsidian's local config. You can add a vault folder manually.");
      }
    } catch (cause) {
      setError(readIpcErrorMessage(cause, "Could not scan for local Obsidian vaults."));
    } finally {
      setDiscovering(false);
    }
  };

  useEffect(() => {
    void obsidianClient()?.discoverVaults().then(setDiscovered).catch(() => undefined);
  }, []);

  const connectVault = (vault: ObsidianVaultConfig) => {
    if (obsidian.vaults.some((existing) => existing.path === vault.path || existing.id === vault.id)) {
      return;
    }
    const nextVaults = [...obsidian.vaults, vault];
    updateObsidian({
      enabled: true,
      vaults: nextVaults,
      defaultVaultId: obsidian.defaultVaultId ?? vault.id
    });
  };

  const handlePickFolder = async () => {
    const client = obsidianClient();
    if (!client) return;
    setPickingFolder(true);
    setError(null);
    try {
      const picked = await client.pickVaultFolder();
      if (picked) {
        connectVault(picked);
      }
    } catch (cause) {
      setError(readIpcErrorMessage(cause, "Could not open the folder picker."));
    } finally {
      setPickingFolder(false);
    }
  };

  const removeVault = (vaultId: string) => {
    const nextVaults = obsidian.vaults.filter((item) => item.id !== vaultId);
    const nextDefault = obsidian.defaultVaultId === vaultId
      ? (nextVaults[0]?.id ?? null)
      : obsidian.defaultVaultId;
    const nextBindings: Record<string, ObsidianWorkspaceBinding> = {};
    for (const [projectId, binding] of Object.entries(obsidian.workspaceBindings)) {
      const updatedVaultId = binding.vaultId === vaultId ? null : binding.vaultId;
      if (updatedVaultId || binding.folder || binding.pinnedNotes.length > 0) {
        nextBindings[projectId] = { ...binding, vaultId: updatedVaultId };
      }
    }
    updateObsidian({
      vaults: nextVaults,
      defaultVaultId: nextDefault,
      workspaceBindings: nextBindings
    });
  };

  const updateWorkspaceBinding = (projectId: string, next: ObsidianWorkspaceBinding | null) => {
    const nextBindings = { ...obsidian.workspaceBindings };
    if (next) {
      nextBindings[projectId] = next;
    } else {
      delete nextBindings[projectId];
    }
    const nextPrompted = obsidian.promptedWorkspaceIds.includes(projectId)
      ? obsidian.promptedWorkspaceIds
      : [...obsidian.promptedWorkspaceIds, projectId];
    updateObsidian({ workspaceBindings: nextBindings, promptedWorkspaceIds: nextPrompted });
  };

  const connectedPaths = new Set(obsidian.vaults.map((vault) => vault.path));
  const unconnectedDiscovered = discovered.filter((vault) => vault.exists && !connectedPaths.has(vault.path));
  const selectedWorkspace = boot.workspaces.find((workspace) => workspace.id === selectedWorkspaceId) ?? boot.workspaces[0] ?? null;

  return (
    <div className="max-w-4xl">
      <SettingsSectionHeader
        title="Obsidian"
        description="Connect local Obsidian vaults as extended project memory. Agents read, search, and update notes directly through Nora's built-in MCP tools without requiring Obsidian plugins."
        icon={BookOpen}
      />

      <SettingRow
        title="Enable Obsidian integration"
        description="Expose Nora's obsidian_* MCP tools to threads and inject workspace vault context automatically."
        control={(
          <ToggleButton
            checked={obsidian.enabled}
            onChange={(enabled) => updateObsidian({ enabled })}
            label={obsidian.enabled ? "Enabled" : "Disabled"}
          />
        )}
      />

      <div className="space-y-3 border-b border-border/60 py-5" {...settingAnchorAttributes("Connected vaults")}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-medium text-foreground">Connected vaults</h3>
            <p className="text-xs text-muted-foreground">
              Connect one shared vault with a subfolder per project, or separate vaults for different workspaces.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="gap-1.5"
              disabled={discovering}
              onClick={() => { void discoverVaults(); }}
            >
              {discovering ? <LoaderCircle className="size-3.5 animate-spin" aria-hidden="true" /> : <RefreshCw className="size-3.5" aria-hidden="true" />}
              Detect vaults
            </Button>
            <Button
              type="button"
              size="sm"
              className="gap-1.5"
              disabled={pickingFolder}
              onClick={() => { void handlePickFolder(); }}
            >
              <FolderPlus className="size-3.5" aria-hidden="true" />
              Add folder…
            </Button>
          </div>
        </div>

        {error ? (
          <p role="alert" className="text-xs text-destructive">{error}</p>
        ) : null}

        {obsidian.vaults.length > 0 ? (
          <ul className="space-y-2">
            {obsidian.vaults.map((vault) => {
              const isDefault = obsidian.defaultVaultId === vault.id;
              return (
                <li
                  key={vault.id}
                  className="flex items-center justify-between gap-3 rounded-lg border border-border/60 bg-background px-3 py-2.5"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="truncate text-sm font-medium text-foreground">{vault.name}</span>
                      {isDefault ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-medium text-primary">
                          <Check className="size-3" aria-hidden="true" />
                          Default
                        </span>
                      ) : null}
                    </div>
                    <p className="truncate font-mono text-xs text-muted-foreground" title={vault.path}>
                      {vault.path}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    {!isDefault ? (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-7 gap-1 text-xs"
                        onClick={() => updateObsidian({ defaultVaultId: vault.id })}
                      >
                        <Star className="size-3.5" aria-hidden="true" />
                        Set default
                      </Button>
                    ) : null}
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="size-7 text-muted-foreground hover:text-destructive"
                      aria-label={`Remove vault ${vault.name}`}
                      onClick={() => removeVault(vault.id)}
                    >
                      <Trash2 className="size-3.5" aria-hidden="true" />
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
        ) : (
          <div className="rounded-lg border border-dashed border-border/70 bg-background/40 px-4 py-3 text-xs text-muted-foreground">
            No vaults connected yet. Click <strong>Detect vaults</strong> to import from Obsidian or <strong>Add folder…</strong> to pick a vault directory.
          </div>
        )}

        {unconnectedDiscovered.length > 0 ? (
          <div className="space-y-1.5 pt-1">
            <p className="text-xs font-medium text-muted-foreground">Detected on this computer</p>
            <ul className="space-y-1.5">
              {unconnectedDiscovered.map((vault) => (
                <li
                  key={vault.id}
                  className="flex items-center justify-between gap-3 rounded-md border border-border/50 bg-muted/20 px-3 py-2"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-medium text-foreground">{vault.name}</p>
                    <p className="truncate font-mono text-[11px] text-muted-foreground" title={vault.path}>
                      {vault.path}
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-7 shrink-0 text-xs"
                    onClick={() => connectVault({ id: vault.id, name: vault.name, path: vault.path })}
                  >
                    Connect
                  </Button>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>

      <div className="space-y-3 py-5" {...settingAnchorAttributes("Workspace bindings")}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-medium text-foreground">Workspace bindings</h3>
            <p className="text-xs text-muted-foreground">
              Optionally map each workspace to a vault, a project subfolder, and pinned notes to inject into new threads.
            </p>
          </div>
          {boot.workspaces.length > 0 && obsidian.vaults.length > 0 ? (
            <Select
              value={selectedWorkspace?.id ?? ""}
              onChange={(event) => setSelectedWorkspaceId(event.target.value)}
              aria-label="Select workspace"
              className="h-8 w-56 text-xs"
            >
              {boot.workspaces.map((workspace) => (
                <option key={workspace.id} value={workspace.id}>
                  {workspace.name}
                </option>
              ))}
            </Select>
          ) : null}
        </div>

        {obsidian.vaults.length === 0 ? (
          <p className="text-xs text-muted-foreground">
            Connect at least one Obsidian vault above to configure workspace subfolders and pinned notes.
          </p>
        ) : !selectedWorkspace ? (
          <p className="text-xs text-muted-foreground">
            Open a workspace in Nora to bind it to an Obsidian subfolder or pin project notes.
          </p>
        ) : (
          <ObsidianWorkspaceBindingCard
            workspaceName={selectedWorkspace.name}
            vaults={obsidian.vaults}
            defaultVaultId={obsidian.defaultVaultId}
            binding={obsidian.workspaceBindings[selectedWorkspace.id]}
            onChange={(next) => updateWorkspaceBinding(selectedWorkspace.id, next)}
          />
        )}
      </div>
    </div>
  );
}
