import { Plus } from "lucide-react";
import { botPlace, canAddBot, emptyComputerMessage } from "@/components/app/logic/bot-list/arrange";
import { ComputerIcon } from "@/components/app/shared/ComputerIcon";
import { Button } from "@/components/ui/button";
import type { BotHomeSectionProps } from "@/components/app/types/botList.types";
import { BotHomeCard } from "./BotHomeCard";

/** One section of the combined list as cards: a device, a workspace or an activity. */
export function BotHomeSection({ section, mixed, actions }: BotHomeSectionProps) {
  const { label, computer, bots } = section;
  return <section aria-label={label ?? "Bots"} className="space-y-3">
    {label && <div className="flex min-h-8 items-center gap-2">
      <h2 className="flex min-w-0 items-center gap-2 text-sm font-medium">{computer && <ComputerIcon environment={computer.environment} className="size-4 shrink-0 text-muted-foreground" />}
        <span className="truncate">{label}</span>{computer?.status && <span className="shrink-0 font-normal text-muted-foreground">· {computer.status}</span>}</h2>
      <span className="flex-1 text-xs tabular-nums text-muted-foreground">{bots.length}</span>
      {computer && canAddBot(computer) && <Button type="button" variant="ghost" size="sm" className="gap-1.5" aria-label={`New bot on ${computer.name}`} onClick={() => actions.newBot(computer)}>
        <Plus className="size-3.5" aria-hidden="true" />New bot</Button>}
    </div>}
    {bots.length ? <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{bots.map((bot) => <BotHomeCard key={bot.key} bot={bot} place={botPlace(bot, section, mixed)} actions={actions} />)}</ul>
      : computer && <p className="text-sm text-muted-foreground">{emptyComputerMessage(computer)}</p>}
  </section>;
}
