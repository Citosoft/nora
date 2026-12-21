import { CircleHelp, GitBranch, Plug, UserCheck } from "lucide-react";
import { BotAvatar } from "@/components/app/shared/BotAvatar";
import { AgentToolIcon } from "@/components/app/shared/Tooling";
import type { WorkflowAgentAvatarProps } from "@/components/app/types/workflowSurface.types";

export function WorkflowAgentAvatar({ agent, size }: WorkflowAgentAvatarProps) {
  if (agent.kind === "condition" || agent.kind === "connector-action") {
    const Icon = agent.kind === "condition" ? GitBranch : Plug;
    return <Icon width={size} height={size} aria-hidden="true" />;
  }
  if (agent.kind === "approval") {
    return (
      <span
        className="grid shrink-0 place-items-center rounded-md border bg-muted/60 text-foreground"
        style={{ width: size, height: size }}
        aria-label="Approval"
      >
        <UserCheck style={{ width: Math.round(size * 0.56), height: Math.round(size * 0.56) }} aria-hidden="true" />
      </span>
    );
  }
  if (agent.avatar) return <BotAvatar avatar={agent.avatar} size={size} className="shrink-0" />;
  if (agent.botId) return <CircleHelp width={size} height={size} className="shrink-0 text-muted-foreground" aria-label="Bot unavailable" />;
  return <span className="shrink-0" style={{ width: size, height: size }}>
    <AgentToolIcon toolId={agent.toolId} label={agent.toolLabel} className="size-full" />
  </span>;
}
