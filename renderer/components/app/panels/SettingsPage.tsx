import { RemoteAccessSettingsSection } from "@/components/app/panels/settings/RemoteAccessSettingsSection";
import { UpdatesSettingsSection } from "@/components/app/panels/settings/updates/UpdatesSettingsSection";
import { DevicesSettingsSection } from "@/components/app/panels/settings/devices/DevicesSettingsSection";
import { OrganizationsSettingsSection } from "@/components/app/panels/settings/OrganizationsSettingsSection";
import { useSettingRowReveal } from "@/components/app/hooks/useSettingRowReveal";
import { AiSettingsSection } from "@/components/app/panels/settings/AiSettingsSection";
import { AppearanceSettingsSection } from "@/components/app/panels/settings/AppearanceSettingsSection";
import { BrowserSettingsSection } from "@/components/app/panels/settings/BrowserSettingsSection";
import { ComputerUseSettingsSection } from "@/components/app/panels/settings/ComputerUseSettingsSection";
import { ObsidianSettingsSection } from "@/components/app/panels/settings/ObsidianSettingsSection";
import { CliSettingsSection } from "@/components/app/panels/settings/CliSettingsSection";
import { ThreadsSettingsSection } from "@/components/app/panels/settings/ThreadsSettingsSection";
import { BotsSettingsSection } from "@/components/app/panels/settings/BotsSettingsSection";
import { DevSettingsSection } from "@/components/app/panels/settings/DevSettingsSection";
import { GeneralSettingsSection } from "@/components/app/panels/settings/GeneralSettingsSection";
import { McpServersSettingsSection } from "@/components/app/panels/settings/McpServersSettingsSection";
import { VaultSettingsSection } from "@/components/app/panels/settings/VaultSettingsSection";
import { IntegrationsSettingsSection } from "@/components/app/panels/settings/IntegrationsSettingsSection";
import { PrivacySettingsSection } from "@/components/app/panels/settings/PrivacySettingsSection";
import { SkillsSettingsSection } from "@/components/app/panels/settings/SkillsSettingsSection";
import { SystemSettingsSection } from "@/components/app/panels/settings/SystemSettingsSection";
import { TerminalSettingsSection } from "@/components/app/panels/settings/TerminalSettingsSection";
import { KeybindingsSettingsSection } from "@/components/app/panels/settings/KeybindingsSettingsSection";
import { NotchIslandSettingsSection } from "@/components/app/panels/settings/NotchIslandSettingsSection";
import { MigrateSettingsSection } from "@/components/app/panels/settings/MigrateSettingsSection";
import { AgentUsageStatsSection } from "@/components/app/panels/settings/AgentUsageStatsSection";
import { VoiceSettingsSection } from "@/components/app/panels/settings/VoiceSettingsSection";
import { WorkbenchSettingsSection } from "@/components/app/panels/settings/WorkbenchSettingsSection";
import { SettingsSidebar } from "@/components/app/panels/settings/SettingsSidebar";
import type { SettingsGroup, SettingsPageProps } from "@/components/app/types/component.types";
import type { SettingRowRevealTarget, SettingsSearchEntry } from "@/components/app/types/settingsSearch.types";
import { Tabs, TabsContent } from "@/components/ui/tabs";
import { trackAnalyticsEvent } from "@/lib/analytics";
import { memo, useCallback, useEffect, useRef, useState } from "react";

export const SettingsPage = memo(function SettingsPage({ initialGroup: destination }: SettingsPageProps) {
  const initialGroup = typeof destination === "string" ? destination : destination?.group;
  const [group, setGroup] = useState<SettingsGroup>(initialGroup ?? "appearance");
  const previousDestination = useRef(destination);
  const contentRef = useRef<HTMLDivElement>(null);
  const [revealTarget, setRevealTarget] = useState<SettingRowRevealTarget | null>(() =>
    typeof destination === "object" ? { ...destination, requestId: 1 } : null);
  useSettingRowReveal(contentRef, group, revealTarget);
  useEffect(() => { trackAnalyticsEvent({ name: "view.opened", properties: { view: `settings:${group}` } }); }, [group]);

  const revealSetting = useCallback((entry: SettingsSearchEntry) => {
    setGroup(entry.group);
    setRevealTarget((previous) => ({ group: entry.group, title: entry.title, requestId: (previous?.requestId ?? 0) + 1 }));
  }, []);

  useEffect(() => {
    if (!destination || destination === previousDestination.current) return;
    previousDestination.current = destination;
    if (typeof destination === "object") revealSetting(destination);
    else {
      setGroup(destination);
      setRevealTarget(null);
    }
  }, [destination, revealSetting]);

  return (
    <div className="settings-page-surface flex h-full min-h-0 flex-col bg-white dark:bg-background">
      <Tabs
        value={group}
        onValueChange={(value: string) => setGroup(value as SettingsGroup)}
        orientation="vertical"
        className="grid min-h-0 flex-1 grid-cols-[220px_minmax(0,1fr)]"
      >
        <SettingsSidebar activeGroup={group} onSelectGroup={setGroup} onRevealSetting={revealSetting} />

        <div ref={contentRef} className="min-h-0 overflow-y-auto px-8 py-6 [contain:layout_paint_style]">
          <TabsContent value="appearance" className="mt-0">
            <AppearanceSettingsSection />
          </TabsContent>

          <TabsContent value="general" className="mt-0">
            <GeneralSettingsSection />
          </TabsContent>

          <TabsContent value="workbench" className="mt-0">
            <WorkbenchSettingsSection />
          </TabsContent>

          <TabsContent value="terminal" className="mt-0">
            <TerminalSettingsSection />
          </TabsContent>

          <TabsContent value="keybindings" className="mt-0">
            <KeybindingsSettingsSection />
          </TabsContent>

          <TabsContent value="migrate" className="mt-0">
            <MigrateSettingsSection />
          </TabsContent>

          <TabsContent value="notchIsland" className="mt-0">
            <NotchIslandSettingsSection />
          </TabsContent>

          <TabsContent value="browser" className="mt-0">
            <BrowserSettingsSection />
          </TabsContent>

          <TabsContent value="cli" className="mt-0">
            <CliSettingsSection />
          </TabsContent>

          <TabsContent value="threads" className="mt-0">
            <ThreadsSettingsSection revealTarget={revealTarget} />
          </TabsContent>

          <TabsContent value="bots" className="mt-0">
            <BotsSettingsSection />
          </TabsContent>

          <TabsContent value="mcp" className="mt-0">
            <McpServersSettingsSection />
          </TabsContent>

          <TabsContent value="vault" className="mt-0">
            <VaultSettingsSection />
          </TabsContent>

          <TabsContent value="computerUse" className="mt-0">
            <ComputerUseSettingsSection />
          </TabsContent>

          <TabsContent value="obsidian" className="mt-0">
            <ObsidianSettingsSection />
          </TabsContent>

          <TabsContent value="agentUsage" className="mt-0">
            <AgentUsageStatsSection />
          </TabsContent>

          <TabsContent value="skills" className="mt-0">
            <SkillsSettingsSection />
          </TabsContent>

          <TabsContent value="integrations" className="mt-0">
            <IntegrationsSettingsSection />
          </TabsContent>
          <TabsContent value="organizations" className="mt-0"><OrganizationsSettingsSection /></TabsContent>
          <TabsContent value="devices" className="mt-0"><DevicesSettingsSection onOpenRelaySettings={() => setGroup("remoteAccess")} onOpenUpdates={() => setGroup("updates")} /></TabsContent>
          <TabsContent value="updates" className="mt-0"><UpdatesSettingsSection /></TabsContent>
          <TabsContent value="remoteAccess" className="mt-0"><RemoteAccessSettingsSection /></TabsContent>

          <TabsContent value="ai" className="mt-0">
            <AiSettingsSection />
          </TabsContent>

          <TabsContent value="voice" className="mt-0">
            <VoiceSettingsSection />
          </TabsContent>

          <TabsContent value="privacy" className="mt-0">
            <PrivacySettingsSection />
          </TabsContent>

          <TabsContent value="system" className="mt-0">
            <SystemSettingsSection />
          </TabsContent>

          {!__NORA_IS_PRODUCTION__ ? (
            <TabsContent value="dev" className="mt-0">
              <DevSettingsSection />
            </TabsContent>
          ) : null}
        </div>
      </Tabs>
    </div>
  );
});
