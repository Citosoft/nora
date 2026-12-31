import { Plus } from "lucide-react";
import { BotNavigationRow } from "@/components/app/panels/bots/BotNavigationRow";
import { ComputerIcon } from "@/components/app/shared/ComputerIcon";
import { Button } from "@/components/ui/button";
import { botPlace, canAddBot, emptyComputerMessage } from "@/components/app/logic/bot-list/arrange";
import type { BotListSectionViewProps } from "@/components/app/types/botList.types";
import { BotListHeading } from "./BotListHeading";

export function BotListSectionView({ section, mixed, now, folded, expanded, onFold, onToggle, actions }: BotListSectionViewProps) {
  const { label, computer, bots } = section;
  return <section aria-label={label ?? "Bots"}>
    {label && <BotListHeading label={label} count={bots.length} folded={folded} onFold={onFold} status={computer?.status}
      icon={computer && <ComputerIcon environment={computer.environment} className="size-3 shrink-0" />}>
      {computer && canAddBot(computer) && <Button type="button" variant="ghost" size="icon" className="size-5 text-muted-foreground" aria-label={`New bot on ${computer.name}`} tooltip={`New bot on ${computer.name}`}
        onClick={() => actions.newBot(computer)}><Plus className="size-3" aria-hidden="true" /></Button>}
    </BotListHeading>}
    {!(label && folded) && (bots.length ? <ul className="space-y-0.5">{bots.map((bot) => <BotNavigationRow key={bot.key} item={bot.item} now={now} dimmed={!bot.computer.online}
      place={botPlace(bot, section, mixed)}
      expanded={expanded.has(bot.key)} onToggle={() => onToggle(bot.key)} onStart={() => actions.message(bot)}
      onOpen={(row) => actions.openRow(bot.computer, row)} onTogglePin={(row) => actions.togglePin(bot.computer, row)}
      onSetSettled={(row, settled) => actions.setSettled(bot.computer, row, settled)} onShowAllThreads={() => actions.showThreads(bot)}
      onShowInfo={() => actions.showInfo(bot)}
      onEdit={bot.item.origin === "built-in" ? undefined : () => actions.edit(bot)}
      onDelete={bot.item.origin === "built-in" ? undefined : () => actions.remove(bot)} />)}</ul>
      : computer && <p className="px-2 pb-2 text-xs text-muted-foreground">{emptyComputerMessage(computer)}</p>)}
  </section>;
}
