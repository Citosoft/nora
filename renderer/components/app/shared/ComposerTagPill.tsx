import { useRemoteRuntimes } from "@/components/app/hooks/useRemoteRuntimes";
import type { ComposerTagIconProps, ComposerTagPillProps } from "@/components/app/types/composerTags.types";
import { cn } from "@/lib/utils";
import { AgentToolIcon } from "./Tooling";
import { ComputerIcon } from "./ComputerIcon";
import { ReferencePill } from "./ReferencePill";

export function ComposerTagIcon({ tag, className }: ComposerTagIconProps) {
  const { hosts } = useRemoteRuntimes();
  if (tag.kind === "model") return <AgentToolIcon toolId={tag.providerKind} label="" connection={null} className={cn("bg-transparent ring-0", className)} imageClassName="size-full" />;
  return <ComputerIcon environment={hosts.find((host) => host.runtime.runtimeId === tag.deviceId)?.runtime.environment ?? "desktop"} className={className} />;
}

/** A device or model tagged in a message. */
export function ComposerTagPill({ tag }: ComposerTagPillProps) {
  return <ReferencePill icon={<ComposerTagIcon tag={tag} className="size-3.5" />} title={tag.kind === "model" ? `Model: ${tag.modelId}` : `Device: ${tag.name}`}>
    <span className="sr-only">{tag.kind === "model" ? "Model " : "Device "}</span>{tag.name}
  </ReferencePill>;
}
