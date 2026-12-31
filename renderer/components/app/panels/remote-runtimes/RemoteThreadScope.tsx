import { useMemo } from "react";
import { BotInfoProvider } from "@/components/app/context/botInfoContext";
import { CenterDiffProvider } from "@/components/app/context/centerDiffContext";
import { ChromeShellPortsProvider } from "@/components/app/context/chromeShellPortsContext";
import { NativeRuntimeContext } from "@/components/app/context/nativeRuntimeContext";
import { OrganizationsContext } from "@/components/app/context/organizationsContext";
import { RemoteHostContext } from "@/components/app/context/remoteRuntimesContext";
import { SessionCenterPortsProvider } from "@/components/app/context/sessionCenterPortsContext";
import { WorkspaceNavigationContext } from "@/components/app/context/workspaceNavigationContext";
import { WorkspaceSidebarPortsProvider } from "@/components/app/context/workspaceSidebarPortsContext";
import { useRemoteRuntimesStore } from "@/components/app/hooks/useRemoteRuntimes";
import { remoteBotChange } from "@/components/app/logic/remote-runtimes/botChanges";
import { openRemoteDraft } from "@/components/app/logic/remote-runtimes/hosts";
import type { RemoteHostIdentity, RemoteThreadScopeProps } from "@/components/app/types/remoteRuntimes.types";
import type { NativeRuntimePorts } from "@/components/app/types/thread-workspace/runtime.types";
import { ThreadWorkspaceComposition } from "@/components/app/views/ThreadWorkspaceComposition";

/**
 * Hosts Nora's thread views over another computer's threads. Every shell region those views can reach for is withheld:
 * files, diffs, Git, tools and organisation sharing there all act on this computer, and would mix the two machines up.
 * Bots are the exception: changing one is sent to the computer that has it.
 * The other computer's own files and terminals are shown beside this scope, by `RemoteToolCenter` and `RemoteChangesColumn`.
 */
export function RemoteThreadScope({ host, content, children }: RemoteThreadScopeProps) {
  const { boot, threads } = content;
  const { runtimeId, name, environment, connection, offers } = host.runtime;
  const { changeBots } = useRemoteRuntimesStore();
  const identity = useMemo<RemoteHostIdentity>(() => ({ runtimeId, name, environment, connection, offers }), [runtimeId, name, environment, connection, offers]);
  const runtime = useMemo<NativeRuntimePorts>(() => ({
    boot, store: threads,
    async request(input) {
      const change = remoteBotChange(input);
      if (!change) throw new Error(`Change this in Nora on ${name}.`);
      return changeBots(runtimeId, change);
    },
    async launch() { openRemoteDraft(threads); return threads.snapshot().layout.activeId; }
  }), [boot, threads, name, runtimeId, changeBots]);
  return <RemoteHostContext.Provider value={identity}><NativeRuntimeContext.Provider value={runtime}>
    <WorkspaceNavigationContext.Provider value={null}><WorkspaceSidebarPortsProvider value={null}>
      <SessionCenterPortsProvider value={null}><ChromeShellPortsProvider value={null}><CenterDiffProvider value={null}>
        <OrganizationsContext.Provider value={null}>
          <ThreadWorkspaceComposition store={threads}><BotInfoProvider>{children}</BotInfoProvider></ThreadWorkspaceComposition>
        </OrganizationsContext.Provider>
      </CenterDiffProvider></ChromeShellPortsProvider></SessionCenterPortsProvider>
    </WorkspaceSidebarPortsProvider></WorkspaceNavigationContext.Provider>
  </NativeRuntimeContext.Provider></RemoteHostContext.Provider>;
}
