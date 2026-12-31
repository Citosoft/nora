import { ThreadRow } from "@/components/app/panels/threads/ThreadRow";
import { ComputerIcon } from "@/components/app/shared/ComputerIcon";
import type { BotListGroupChatsProps } from "@/components/app/types/botList.types";

/** Group chats by the computer they are on, which is named once there are several. */
export function BotListGroupChats({ groupChats, mixed, now, actions }: BotListGroupChatsProps) {
  return <>{groupChats.map(({ computer, rows }) => <div key={computer.id} className={`space-y-0.5 ${computer.online ? "" : "opacity-60"}`}>
    {mixed && <p className="flex items-center gap-1.5 px-2 pt-1 text-[10px] text-muted-foreground"><ComputerIcon environment={computer.environment} className="size-3 shrink-0" /><span className="truncate">{computer.name}</span></p>}
    {rows.map((row) => <ThreadRow key={row.id} row={row} now={now} workspace={null} request={null} onOpen={() => actions.openRow(computer, row)}
      onTogglePin={() => actions.togglePin(computer, row)} onSetSettled={(_row, settled) => actions.setSettled(computer, row, settled)}
      onRename={(_row, title) => actions.rename(computer, row, title)} onDiscardDraft={() => actions.discardDraft(computer, row)} />)}
  </div>)}</>;
}
