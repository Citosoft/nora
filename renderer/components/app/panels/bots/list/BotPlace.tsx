import { FolderGit2 } from "lucide-react";
import { ComputerIcon } from "@/components/app/shared/ComputerIcon";
import type { BotPlaceProps } from "@/components/app/types/botList.types";

/** The computer and workspace a listed bot is in. The row's own label says the same to screen readers. */
export function BotPlace({ computer, workspaceName }: BotPlaceProps) {
  if (!computer && !workspaceName) return null;
  return <span aria-hidden="true" title={[computer?.name, workspaceName].filter(Boolean).join(" · ")} className="flex min-w-0 items-center gap-2 text-xs text-muted-foreground">
    {computer && <span className="flex min-w-0 items-center gap-1"><ComputerIcon environment={computer.environment} className="size-3 shrink-0" /><span className="truncate">{computer.name}</span></span>}
    {workspaceName && <span className="flex min-w-0 items-center gap-1"><FolderGit2 className="size-3 shrink-0" /><span className="truncate">{workspaceName}</span></span>}
  </span>;
}
