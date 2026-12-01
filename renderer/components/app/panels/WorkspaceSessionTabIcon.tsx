import { AgentToolIcon } from "@/components/app/shared/Tooling";
import { BotAvatar } from "@/components/app/shared/BotAvatar";
import { BotAvatarStack } from "@/components/app/shared/BotAvatarStack";
import { isWorkspaceTaskMarkdownPath } from "@/components/app/logic/workspaceNoraPaths";
import type { WorkspaceSessionTabIconProps } from "@/components/app/types/sessionTabOverflow.types";
import { CircleDot, Expand, FileText, GitPullRequest, Globe, LayoutPanelTop, ListTodo, MessageSquare, TerminalSquare } from "lucide-react";

export function WorkspaceSessionTabIcon({ tab }: WorkspaceSessionTabIconProps) {
  switch (tab.kind) {
    case "agent":
      return <AgentToolIcon toolId={tab.toolId} label={tab.toolLabel} className="size-4 shrink-0 rounded-sm bg-transparent" imageClassName="size-4 rounded-sm" />;
    case "terminal":
      return <TerminalSquare className="size-4 shrink-0" />;
    case "forge":
      return tab.forgeKind === "issue"
        ? <CircleDot className="size-4 shrink-0" />
        : <GitPullRequest className="size-4 shrink-0" />;
    case "thread":
      if (tab.participants?.kind === "direct") return <BotAvatar avatar={tab.participants.bot.avatar} size={16} className="shrink-0" />;
      if (tab.participants?.kind === "group") return <BotAvatarStack members={tab.participants.members} size={16} label="Group chat" />;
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
