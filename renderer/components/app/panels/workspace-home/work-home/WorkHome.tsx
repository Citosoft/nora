import { useMemo } from "react";
import { useCanonicalAppSnapshot } from "@/components/app/hooks/useAppDomainState";
import { useWorkspaceHome } from "@/components/app/hooks/useWorkspaceHome";
import { findWorkspaceProject } from "@/components/app/logic/work-home/project";
import { buildWorkspaceGroups } from "@/components/app/logic/workspaceGroups";
import { WorkspaceHomeActivity } from "../WorkspaceHomeActivity";
import { WorkspaceHomeComposer } from "../WorkspaceHomeComposer";
import { WorkHomeBody } from "./WorkHomeBody";

/** The landing for the Work experience. It needs the workspace's project to read its workflows; without one it falls back to a plain composer and activity list. */
export function WorkHome() {
  const home = useWorkspaceHome();
  const snapshot = useCanonicalAppSnapshot();
  const project = useMemo(() => home.workspace ? findWorkspaceProject(buildWorkspaceGroups(snapshot, new Set()), home.workspace) : null, [snapshot, home.workspace]);
  if (home.workspace && project) return <WorkHomeBody home={home} workspace={home.workspace} projectId={project.project.id} />;
  return <section aria-label="Home" className="workspace-home min-h-0 flex-1 overflow-y-auto">
    <div className="mx-auto flex max-w-4xl flex-col gap-8 px-6 py-10">
      <header className="space-y-4">
        <h1 className="text-2xl font-semibold tracking-tight">Ask Nora</h1>
        <WorkspaceHomeComposer disabled={!home.workspace} onStart={home.onNewThread} />
      </header>
      <WorkspaceHomeActivity {...home} />
    </div>
  </section>;
}
