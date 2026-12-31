import { buildSessionCenterSurfacePortsFromAssembly } from "@/components/app/logic/buildSignedInRegionPortsFromAssembly";
import type { AppShellSignedInAssemblySources } from "@/components/app/types/appShellSignedInAssemblySources.types";
import { DEFAULT_APP_SETTINGS } from "@shared/appTypes";
import assert from "node:assert/strict";
import test from "node:test";

test("buildSessionCenterSurfacePortsFromAssembly forwards session slices and core theme fields", () => {
  const snapshot = { project: null } as AppShellSignedInAssemblySources["core"]["snapshot"];
  const sessionSurfaceBase = { focusedBrowserTab: null } as AppShellSignedInAssemblySources["sessionSurface"];
  const centerTabs = {} as AppShellSignedInAssemblySources["centerTabs"];
  const resolvedTheme = "dark" as const;
  const terminalThemeId = "vscode-dark" as AppShellSignedInAssemblySources["sessionSurface"]["terminalThemeId"];
  const terminalFontId = "jetbrains-mono" as AppShellSignedInAssemblySources["sessionSurface"]["terminalFontId"];

  const sessionSurface = { ...sessionSurfaceBase, terminalThemeId, terminalFontId };
  let settingsGroup: string | undefined;
  const reconnectedProviders: string[] = [];

  const assembly = {
    core: { snapshot, resolvedTheme, appSettings: DEFAULT_APP_SETTINGS, openSettingsPage: (group) => { settingsGroup = group; } } as AppShellSignedInAssemblySources["core"],
    sessionSurface,
    centerTabs,
    forge: {
      forgeOverview: null,
      isLoadingForgeOverview: false,
      refreshForgeOverview: () => undefined,
      connectForgeAccount: async (provider: string) => { reconnectedProviders.push(provider); }
    }
  } as unknown as AppShellSignedInAssemblySources;

  const ports = buildSessionCenterSurfacePortsFromAssembly(assembly);

  assert.strictEqual(ports.sessionSurface, sessionSurface);
  assert.strictEqual(ports.centerTabs, centerTabs);
  assert.strictEqual(ports.resolvedTheme, resolvedTheme);
  assert.strictEqual(ports.terminalThemeId, terminalThemeId);
  assert.strictEqual(ports.terminalFontId, terminalFontId);
  assert.strictEqual(ports.threadBackdrop, DEFAULT_APP_SETTINGS.threadBackdrop);
  assert.equal(ports.forgeItems.projectId, null);
  assert.equal(ports.forgeItems.overview, null);
  ports.forgeItems.reconnect("gitlab");
  assert.deepEqual(reconnectedProviders, ["gitlab"]);
  ports.forgeItems.openIntegrations();
  assert.equal(settingsGroup, "integrations");
  ports.onOpenThreadSettings();
  assert.equal(settingsGroup, "threads");
});
