import { getWorkspaceRunnableScripts, hasWorkspaceRunnableScripts } from "@/components/app/logic/workspaceScripts";
import type { WorkspaceToolProps } from "@/components/app/types/workspaceNavigation.types";
import { Button } from "@/components/ui/button";
import { DropdownMenu } from "@/components/ui/dropdown-menu";
import { WorkspaceScriptMenuItems } from "./WorkspaceScriptMenuItems";
import { WorkspaceSetupScriptMenuItems } from "./WorkspaceSetupScriptMenuItems";

export function WorkspaceScriptsMenu({ workspace }: WorkspaceToolProps) {
  const scripts = getWorkspaceRunnableScripts(workspace);
  if (!hasWorkspaceRunnableScripts(scripts)) return null;
  return <DropdownMenu align="end" trigger={<Button variant="ghost" size="sm" className="app-no-drag h-8 text-xs text-muted-foreground hover:text-foreground">Scripts</Button>}>
    <WorkspaceScriptMenuItems workspace={workspace} scripts={scripts.packageScripts} />
    <WorkspaceSetupScriptMenuItems workspace={workspace} />
  </DropdownMenu>;
}
