import { AgentToolIcon } from "@/components/app/shared/Tooling";
import { BotAvatar } from "@/components/app/shared/BotAvatar";
import { BotAvatarStack } from "@/components/app/shared/BotAvatarStack";
import { SpeakerAvatar } from "@/components/app/shared/SpeakerAvatar";
import { isWorkspaceTaskMarkdownPath } from "@/components/app/logic/workspaceNoraPaths";
import type { WorkspaceSessionTabIconProps } from "@/components/app/types/sessionTabOverflow.types";
import { Activity, CircleDot, Expand, FileText, GitPullRequest, Globe, LayoutPanelTop, ListTodo, MessageSquare, TerminalSquare } from "lucide-react";

export function WorkspaceSessionTabIcon({ tab }: WorkspaceSessionTabIconProps) {
  switch (tab.kind) {
    case "agent":
      return <AgentToolIcon toolId={tab.toolId} label={tab.toolLabel} className="size-4" />;
    case "terminal":
      if (tab.detectedAgent) {
        return (
          <AgentToolIcon
            toolId={tab.detectedAgent.toolId}
            label={tab.detectedAgent.label}
            className="size-4"
          />
        );
      }
      return <TerminalSquare className="size-4 shrink-0" />;
    case "forge":
      return tab.forgeKind === "issue"
        ? <CircleDot className="size-4 shrink-0" />
        : tab.forgeKind === "workflow_run"
          ? <Activity className="size-4 shrink-0" />
          : <GitPullRequest className="size-4 shrink-0" />;
    case "thread":
      if (tab.participants?.kind === "direct") {
        const { botId, avatar } = tab.participants.bot;
        return <SpeakerAvatar botId={botId} avatar={avatar} size={16} className="shrink-0" />;
      }
      if (tab.participants?.kind === "group") return <BotAvatarStack members={tab.participants.members} size={16} label="Group chat" />;
      if (tab.bot) return <BotAvatar avatar={tab.bot.avatar} size={16} label={tab.bot.name} className="shrink-0" />;
      if (tab.providerKind) return <AgentToolIcon connection={tab.providerConnection} toolId={tab.providerKind} label={tab.providerLabel ?? tab.providerKind} className="size-4" />;
      return <MessageSquare className="size-4 shrink-0" />;
    case "view":
      return <LayoutPanelTop className="size-4 shrink-0" />;
    case "file":
      return isWorkspaceTaskMarkdownPath(tab.path)
        ? <ListTodo className="size-4 shrink-0" />
        : <FileText className="size-4 shrink-0" />;
    case "diff":
      return <Expand className="size-4 shrink-0" />;
    case "browser":
      return tab.faviconUrl
        ? <img src={tab.faviconUrl} alt="" className="size-4 shrink-0 rounded-sm object-contain" />
        : <Globe className="size-4 shrink-0" />;
  }
}
