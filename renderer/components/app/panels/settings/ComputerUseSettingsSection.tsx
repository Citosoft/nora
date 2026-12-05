import { useEffect, useState } from "react";
import { noraSystemClient } from "@/components/app/clients/noraSystemClient";
import { useComputerUseStatus } from "@/components/app/hooks/useComputerUseStatus";
import { useSettingsRuntime } from "@/components/app/hooks/useSettingsRuntime";
import { detectKeybindingPlatform } from "@/components/app/logic/keybindings/keybindingSet";
import { SettingRow, SettingsSectionHeader, ToggleButton } from "@/components/app/panels/settings/settingsUi";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { DesktopPermissionState } from "@shared/types/computer-use/computerUse.types";
import type { ComputerUseSettings } from "@shared/types/computer-use/settings.types";
import { CheckCircle2, Download, ExternalLink, LoaderCircle, Monitor, RefreshCw, RotateCcw, ShieldAlert } from "lucide-react";

const isMac = detectKeybindingPlatform() === "darwin";

function permissionBadge(state: DesktopPermissionState | undefined) {
  if (state === "granted") {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-500">
        <CheckCircle2 className="size-3.5" aria-hidden="true" />
        Granted
      </span>
    );
  }
  if (state === "denied") {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-500">
        <ShieldAlert className="size-3.5" aria-hidden="true" />
        Not granted
      </span>
    );
  }
  return <span className="text-xs text-muted-foreground">{state ?? "Checking…"}</span>;
}

export function ComputerUseSettingsSection() {
  const { appSettings, updateComputerUse } = useSettingsRuntime();
  const computerUse = useComputerUseStatus();
  const [driverPathDraft, setDriverPathDraft] = useState(appSettings.computerUse.driverPath ?? "");
  const [openedScreenRecording, setOpenedScreenRecording] = useState(false);

  useEffect(() => {
    setDriverPathDraft(appSettings.computerUse.driverPath ?? "");
  }, [appSettings.computerUse.driverPath]);

  // Re-check OS permissions automatically when the user returns from System Settings.
  useEffect(() => {
    const onFocus = () => { void computerUse.refresh(); };
    window.addEventListener("focus", onFocus);
    return () => { window.removeEventListener("focus", onFocus); };
  }, [computerUse.refresh]);

  const applyComputerUsePatch = (patch: Partial<ComputerUseSettings>): void => {
    updateComputerUse(patch);
    // Re-read driver detection/status shortly after settings persist in main.
    setTimeout(() => { void computerUse.refresh(); }, 150);
  };

  const installProgress = computerUse.status?.installProgress;
  const isInstalling =
    installProgress?.phase === "checking" ||
    installProgress?.phase === "downloading" ||
    installProgress?.phase === "verifying" ||
    installProgress?.phase === "extracting";

  return (
    <div className="max-w-4xl">
      <SettingsSectionHeader
        title="Computer Use"
        description="Opt-in OS desktop automation powered by cua-driver. Every desktop window requires explicit per-window authorization before an agent can inspect or interact with it."
        icon={Monitor}
      />

      <SettingRow
        title="Enable OS Desktop Computer Use"
        description="Allow Nora threads to list desktop windows and request per-window access via cua-driver. Browser CDP tools work separately without OS permissions."
        control={(
          <ToggleButton
            checked={appSettings.computerUse.enabled}
            onChange={(enabled) => applyComputerUsePatch({ enabled })}
            label={appSettings.computerUse.enabled ? "Enabled" : "Disabled"}
          />
        )}
      />

      <SettingRow
        title="Allow Bots To Request Desktop Access"
        description="When enabled, bot threads may also request per-window authorization (plain workers remain browser-only)."
        control={(
          <ToggleButton
            checked={appSettings.computerUse.allowBots}
            onChange={(allowBots) => applyComputerUsePatch({ allowBots })}
            disabled={!appSettings.computerUse.enabled}
            label={appSettings.computerUse.allowBots ? "Allowed" : "Disabled"}
          />
        )}
      />

      <SettingRow
        title="cua-driver"
        description={
          computerUse.status?.driverAvailable
            ? `Installed at ${computerUse.status.driverPath}`
            : "Required for OS desktop computer use. Downloads the official prebuilt binary for your OS (macOS, Windows, or Linux) into Nora's managed tools folder."
        }
        control={(
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border p-2.5">
              <div className="min-w-0 space-y-0.5">
                {computerUse.status?.driverAvailable ? (
                  <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-500">
                    <CheckCircle2 className="size-3.5" aria-hidden="true" />
                    Installed
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-500">
                    <ShieldAlert className="size-3.5" aria-hidden="true" />
                    Not installed
                  </span>
                )}
                {computerUse.status?.driverPath && (
                  <p className="truncate text-xs text-muted-foreground" title={computerUse.status.driverPath}>
                    {computerUse.status.driverPath}
                  </p>
                )}
              </div>
              <Button
                type="button"
                variant={computerUse.status?.driverAvailable ? "outline" : "default"}
                size="sm"
                disabled={isInstalling}
                onClick={() => void computerUse.installDriver()}
              >
                {isInstalling ? (
                  <LoaderCircle className="size-3.5 motion-safe:animate-spin" aria-hidden="true" />
                ) : (
                  <Download className="size-3.5" aria-hidden="true" />
                )}
                {isInstalling
                  ? "Installing…"
                  : computerUse.status?.driverAvailable
                    ? "Reinstall / Update"
                    : "Install cua-driver"}
              </Button>
            </div>

            {installProgress && installProgress.phase !== "idle" && (
              <div className="space-y-1.5" aria-live="polite">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className={installProgress.phase === "error" ? "text-destructive" : "text-muted-foreground"}>
                    {installProgress.message}
                  </span>
                  {typeof installProgress.percent === "number" && installProgress.phase !== "error" && (
                    <span className="tabular-nums text-muted-foreground">{installProgress.percent}%</span>
                  )}
                </div>
                {isInstalling && (
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                    <div
                      className="h-full rounded-full bg-primary transition-[width] duration-150"
                      style={{ width: `${Math.max(4, installProgress.percent ?? 12)}%` }}
                    />
                  </div>
                )}
              </div>
            )}

            <div className="flex gap-2">
              <Input
                value={driverPathDraft}
                onChange={(event) => setDriverPathDraft(event.target.value)}
                placeholder="Custom cua-driver path (optional override)"
                aria-label="cua-driver binary path"
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => applyComputerUsePatch({ driverPath: driverPathDraft.trim() || null })}
              >
                Save
              </Button>
            </div>
          </div>
        )}
      />

      <SettingRow
        title="OS Permissions"
        description={
          isMac
            ? "macOS requires Accessibility (to inspect UI trees and send clicks/typing) and Screen Recording (to capture windows and read titles). Restart Nora after granting Screen Recording."
            : "OS-level Accessibility and Screen Recording status reported by cua-driver."
        }
        control={(
          <div className="space-y-2.5">
            <div className="space-y-2 rounded-md border p-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="space-y-0.5">
                  <p className="text-xs font-medium">Accessibility</p>
                  {permissionBadge(computerUse.status?.permissions.accessibility)}
                </div>
                {isMac && (
                  <Button
                    type="button"
                    variant={computerUse.status?.permissions.accessibility === "granted" ? "ghost" : "outline"}
                    size="sm"
                    onClick={() => void computerUse.openPermissionSettings("accessibility")}
                  >
                    <ExternalLink className="size-3.5" aria-hidden="true" />
                    {computerUse.status?.permissions.accessibility === "granted" ? "Open Settings" : "Grant Access"}
                  </Button>
                )}
              </div>
              <div className="flex items-center justify-between gap-2 border-t pt-2">
                <div className="space-y-0.5">
                  <p className="text-xs font-medium">Screen Recording</p>
                  {permissionBadge(computerUse.status?.permissions.screenRecording)}
                </div>
                {isMac && (
                  <Button
                    type="button"
                    variant={computerUse.status?.permissions.screenRecording === "granted" ? "ghost" : "outline"}
                    size="sm"
                    onClick={() => {
                      setOpenedScreenRecording(true);
                      void computerUse.openPermissionSettings("screen-recording");
                    }}
                  >
                    <ExternalLink className="size-3.5" aria-hidden="true" />
                    {computerUse.status?.permissions.screenRecording === "granted" ? "Open Settings" : "Grant Access"}
                  </Button>
                )}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={computerUse.loading}
                onClick={() => void computerUse.refresh()}
              >
                <RefreshCw className="size-3.5" aria-hidden="true" />
                Refresh
              </Button>
              {isMac && (openedScreenRecording || computerUse.status?.permissions.screenRecording === "denied") && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => void noraSystemClient.relaunchApplication()}
                >
                  <RotateCcw className="size-3.5" aria-hidden="true" />
                  Restart Nora
                </Button>
              )}
            </div>
            {computerUse.error && <p role="alert" className="text-xs text-destructive">{computerUse.error}</p>}
          </div>
        )}
      />

      <SettingRow
        title="Authorized Windows (This Session)"
        description="Window grants stay in memory only and reset when Nora restarts. Revoke access at any time."
        control={(
          <div className="space-y-2">
            {!computerUse.status?.authorizedWindows.length ? (
              <p className="text-xs text-muted-foreground">No windows are currently authorized.</p>
            ) : (
              <div className="space-y-2">
                {computerUse.status.authorizedWindows.map((grant) => (
                  <div key={`${grant.scope}:${grant.conversationId ?? ""}:${grant.windowId}`} className="flex items-center justify-between gap-2 rounded-md border px-2.5 py-1.5 text-xs">
                    <div className="min-w-0">
                      <p className="truncate font-medium">{grant.appName}{grant.windowTitle ? ` — ${grant.windowTitle}` : ""}</p>
                      <p className="text-muted-foreground">Scope: {grant.scope}</p>
                    </div>
                    <Button type="button" variant="ghost" size="sm" onClick={() => void computerUse.revokeWindow(grant.windowId)}>
                      Revoke
                    </Button>
                  </div>
                ))}
                <Button type="button" variant="outline" size="sm" onClick={() => void computerUse.revokeAllWindows()}>
                  Revoke All Windows
                </Button>
              </div>
            )}
          </div>
        )}
      />
    </div>
  );
}
