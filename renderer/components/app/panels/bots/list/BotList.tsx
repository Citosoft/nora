import { useMemo, useState } from "react";
import { Plus } from "lucide-react";
import { useThreadTime } from "@/components/app/hooks/useThreadTime";
import { arrangeBots } from "@/components/app/logic/bot-list/arrange";
import { Button } from "@/components/ui/button";
import { ServerBotsPlanNotice } from "@/components/app/shared/ServerBotsPlanNotice";
import type { BotListProps } from "@/components/app/types/botList.types";
import { BotListGroupChats } from "./BotListGroupChats";
import { BotListHeading } from "./BotListHeading";
import { BotListNotices } from "./BotListNotices";
import { BotListRail } from "./BotListRail";
import { BotListSectionView } from "./BotListSectionView";
import { BotListViewOptions } from "./BotListViewOptions";

const toggled = (values: readonly string[], value: string): string[] => values.includes(value) ? values.filter((entry) => entry !== value) : [...values, value];

/** Bots mode: every device's bots and group chats in one list. */
export function BotList({ computers, view, onViewChange, query, collapsed, actions, onNewGroup }: BotListProps) {
  const now = useThreadTime();
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(() => new Set());
  const { sections, groupChats, unread, mixed, summary, empty } = useMemo(() => arrangeBots(computers, view, query), [computers, view, query]);
  if (collapsed) return <BotListRail bots={sections.flatMap((section) => section.bots)} mixed={mixed} onMessage={actions.message} />;
  const filtered = query.trim() !== "" || view.show !== "all";
  const ownBots = computers.some(({ bots }) => bots.some(({ item }) => item.origin !== "built-in"));
  const fold = (id: string): void => onViewChange({ folded: toggled(view.folded, id) });
  return <>
    <div className="flex h-7 shrink-0 items-center gap-1 pl-4 pr-3 text-[11px] text-muted-foreground">
      <span role="status" className="min-w-0 flex-1 truncate">{summary}</span>
      <BotListViewOptions computers={computers.map(({ computer }) => computer)} view={view} onChange={onViewChange} />
    </div>
    <nav aria-label="Bots" className="min-h-0 flex-1 space-y-2 overflow-y-auto px-1.5 pb-2">
      {sections.map((section) => <BotListSectionView key={section.id} section={section} mixed={mixed} now={now} folded={!filtered && view.folded.includes(section.id)} expanded={expanded}
        onFold={() => fold(section.id)} onToggle={(key) => setExpanded((current) => new Set(toggled([...current], key)))} actions={actions} />)}
      {(groupChats.length > 0 || (onNewGroup && !filtered)) && <section aria-label="Groups">
        <BotListHeading label="Groups" folded={!filtered && view.folded.includes("groups")} onFold={() => fold("groups")}>
          {onNewGroup && <Button type="button" variant="ghost" size="icon" className="size-5 text-muted-foreground" aria-label="New group" tooltip="New group" onClick={onNewGroup}>
            <Plus className="size-3" aria-hidden="true" /></Button>}</BotListHeading>
        {(filtered || !view.folded.includes("groups")) && (groupChats.length ? <BotListGroupChats groupChats={groupChats} mixed={mixed} now={now} actions={actions} /> : <p className="px-2 py-1 text-xs text-muted-foreground">Start a group to have several bots work on something together.</p>)}
      </section>}
      <ServerBotsPlanNotice place="list" className="mx-0.5 rounded-md border border-border px-2 py-2" />
      <BotListNotices unread={unread} empty={empty} view={view} onViewChange={onViewChange} />
      {!filtered && !ownBots && <p className="px-2 py-2 text-xs text-muted-foreground">Create a bot with New bot, or ask Nora to make one for you.</p>}
    </nav>
  </>;
}
