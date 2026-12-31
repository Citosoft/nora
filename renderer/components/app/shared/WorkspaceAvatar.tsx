import { useState } from "react";
import { cn } from "@/lib/utils";
import { workspaceAvatarColor, workspaceInitials } from "@/components/app/logic/workspace-navigation/avatar";
import type { WorkspaceAvatarProps } from "@/components/app/types/workspaceAvatar.types";
import { useWorkspaceAvatarColor } from "@/components/app/hooks/useWorkspaceAvatarColor";
import { useWorkspaceAvatarSource } from "@/components/app/hooks/useWorkspaceAvatarSource";
import { useRemoteHost } from "@/components/app/hooks/useRemoteHost";
import { AccountAvatarImage } from "./AccountAvatarImage";
import { PersonalWorkspaceArt } from "./PersonalWorkspaceArt";

export function WorkspaceAvatar({ workspace, runtimeId, size = "default", logoStyle = "tile" }: WorkspaceAvatarProps) {
  const surroundingHost = useRemoteHost();
  const computer = runtimeId ?? surroundingHost?.runtimeId;
  // The same project has the same ID on every computer, and the saved colours and logos are for this one's.
  const id = computer ? `${computer}:${workspace.id}` : workspace.id;
  const selectedColor = useWorkspaceAvatarColor(id);
  const source = useWorkspaceAvatarSource(id);
  const [failedLogo, setFailedLogo] = useState<string | null>(null);
  const sizeClass = { small: "size-5 text-[8px]", default: "size-7 text-[9px]", large: "size-11 rounded-lg text-sm" }[size];
  const frame = cn("inline-flex shrink-0 select-none overflow-hidden rounded-md", sizeClass);
  if (source.kind === "personal") return <span aria-hidden="true" title={workspace.name} data-workspace-avatar={id} className={frame}>
    <AccountAvatarImage fallback={<PersonalWorkspaceArt className="size-full" />} />
  </span>;
  if (source.kind === "logo" && failedLogo !== source.dataUrl) return <span aria-hidden="true" title={workspace.name} data-workspace-avatar={id}
    className={cn(frame, "items-center justify-center", logoStyle === "tile" && "bg-white p-0.5 ring-1 ring-inset ring-black/10")}>
    <img src={source.dataUrl} alt="" className="size-full object-contain" onError={() => setFailedLogo(source.dataUrl)} />
  </span>;
  return <span aria-hidden="true" title={workspace.name} data-workspace-avatar={id}
    className={`${frame} items-center justify-center font-semibold leading-none tracking-wide text-white ${workspaceAvatarColor(id, selectedColor)}`}>
    {workspaceInitials(workspace.name)}
  </span>;
}
