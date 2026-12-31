import { SquareTerminal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useNewTerminal } from "@/components/app/hooks/useNewTerminal";
import { useWorkspaceNavigation } from "@/components/app/hooks/useWorkspaceNavigation";
import { useWorkspaceSidebarPorts } from "@/components/app/hooks/useWorkspaceSidebarPorts";
import { ADD_SERVER_SETTING } from "@/components/app/constants/deviceSettings";
import { WorkspaceAvatar } from "@/components/app/shared/WorkspaceAvatar";
import type { RemoteWorkspaceHomeProps } from "@/components/app/types/workspace-home/home.types";
import { WorkspaceHomeTools } from "./WorkspaceHomeTools";

/** The home for a direct SSH workspace, which has tools and terminals but no threads. */
export function RemoteWorkspaceHome({ project, location }: RemoteWorkspaceHomeProps) {
  const openNewTerminal = useNewTerminal();
  const { openTool } = useWorkspaceNavigation();
  const { onOpenDevicesSettings } = useWorkspaceSidebarPorts();
  return <section aria-label="Workspace home" className="workspace-home min-h-0 flex-1 overflow-y-auto">
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-6 px-6 py-6 sm:px-8 sm:py-8">
      <header className="relative overflow-hidden rounded-xl border bg-card/60">
        <div aria-hidden="true" className="pixel-dots pointer-events-none absolute inset-0 [mask-image:linear-gradient(to_right,transparent_15%,black)]" />
        <div className="relative flex flex-col gap-4 px-5 py-5">
          <div className="flex min-w-0 items-center gap-3">
            <WorkspaceAvatar workspace={{ id: project.id, name: project.name }} logoStyle="plain" />
            <div className="min-w-0">
              <h1 className="break-words text-2xl font-semibold tracking-tight">{project.name}</h1>
              <p className="break-all font-mono text-[10px] text-muted-foreground">{location.host}:{location.remotePath}</p>
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="max-w-prose text-sm text-muted-foreground">This project only has terminals, because Nora is not running on the server. Set the server up to run threads there, then add this folder from it.</p>
            <div className="flex shrink-0 gap-2"><Button variant="outline" onClick={() => onOpenDevicesSettings(ADD_SERVER_SETTING)}>Set up server</Button>
            <Button className="gap-1.5" onClick={() => openNewTerminal(project.id)}><SquareTerminal className="size-4" aria-hidden="true" />New terminal</Button></div>
          </div>
        </div>
      </header>
      <WorkspaceHomeTools projectId={project.id} git={project.versionControl === "git"} onOpenTool={(tool) => openTool(project.id, tool)} />
    </div>
  </section>;
}
