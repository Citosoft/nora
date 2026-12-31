import { useMemo } from "react";
import { Bot, Plus, Users } from "lucide-react";
import { GROUP_MEMBERS_MIN } from "@shared/bots/contracts";
import { BOTS_HOME_COLUMN_CLASS, BOTS_HOME_SCROLL_CLASS } from "@/components/app/constants/botsHomeLayout";
import { useBotList } from "@/components/app/hooks/useBotList";
import { useBotTemplates } from "@/components/app/hooks/useBotTemplates";
import { useThreadNavigationPorts } from "@/components/app/hooks/useThreadNavigationPorts";
import { useThreadTime } from "@/components/app/hooks/useThreadTime";
import { arrangeBots } from "@/components/app/logic/bot-list/arrange";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { BotsHomeProps } from "@/components/app/types/botList.types";
import { BotHomeSection } from "./BotHomeSection";
import { BotsHomeTabs } from "./BotsHomeTabs";
import { BotsIntro } from "./BotsIntro";
import { BotTemplateDialog } from "./BotTemplateDialog";
import { BotListDialogs } from "./list/BotListDialogs";
import { BotListGroupChats } from "./list/BotListGroupChats";
import { BotListNotices } from "./list/BotListNotices";
import { BotListViewOptions } from "./list/BotListViewOptions";

/**
 * The center view in Bots mode when no chat is open: every device's bots and groups in the sidebar's own view, with an
 * introduction until there is a bot. It acts on several computers, so it must not be mounted inside a `RemoteThreadScope`.
 */
export function BotsHome({ remote }: BotsHomeProps) {
  const { state: { layout: { focusedWorkspaceId } } } = useThreadNavigationPorts();
  const { computers, view, onViewChange, actions, error, newBot, newGroup, dialogs } = useBotList(focusedWorkspaceId, remote);
  const { templates, templateRole } = useBotTemplates(focusedWorkspaceId);
  const now = useThreadTime();
  const { sections, groupChats, unread, mixed, summary, empty } = useMemo(() => arrangeBots(computers, view, ""), [computers, view]);
  const hasBots = computers.some(({ bots }) => bots.some(({ item }) => item.origin !== "built-in"));
  const canCreate = !remote || remote.content !== null;
  return <section aria-label="Bots home" className={cn(BOTS_HOME_SCROLL_CLASS, "overflow-y-auto")}>
    <div className={cn(BOTS_HOME_COLUMN_CLASS, "gap-9 pb-10 sm:pb-14")}>
      <BotsHomeTabs page="bots" />
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div><div className="mb-3 flex items-center gap-2 text-xs text-muted-foreground"><Bot className="size-4" aria-hidden="true" /><span role="status">{summary}</span></div>
          <h1 className="text-3xl font-semibold tracking-tight">Your bots</h1></div>
        <div className="flex flex-wrap items-center gap-2">
          <BotListViewOptions computers={computers.map(({ computer }) => computer)} view={view} onChange={onViewChange} />
          <BotTemplateDialog templates={templates} templateRole={templateRole} onUse={newBot} />
          {newGroup && <Button type="button" variant="outline" className="gap-1.5" onClick={newGroup}><Users className="size-4" aria-hidden="true" />New group</Button>}
          {hasBots && <Button type="button" className="gap-1.5" disabled={!canCreate} onClick={() => newBot()}><Plus className="size-4" aria-hidden="true" />New bot</Button>}</div>
      </header>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      {!hasBots && computers.every(({ read }) => read) && <BotsIntro onNewBot={() => newBot()} faces={[...templates.suggested, ...templates.more]} />}
      {sections.map((section) => <BotHomeSection key={section.id} section={section} mixed={mixed} actions={actions} />)}
      {(unread.length > 0 || empty) && <div><BotListNotices unread={unread} empty={empty} view={view} onViewChange={onViewChange} /></div>}
      {(groupChats.length > 0 || (newGroup && view.show === "all")) && <section aria-labelledby="bots-home-groups" className="space-y-3">
        <h2 id="bots-home-groups" className="text-sm font-medium">Groups</h2>
        {groupChats.length ? <div className="space-y-2 rounded-md border p-1"><BotListGroupChats groupChats={groupChats} mixed={mixed} now={now} actions={actions} /></div>
          : <p className="text-sm text-muted-foreground">Put {GROUP_MEMBERS_MIN} or more bots in a group to work on something together. @mention who should answer.</p>}
      </section>}
    </div>
    <BotListDialogs {...dialogs} />
  </section>;
}
