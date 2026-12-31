import { modelName } from "@shared/providers/modelName";
import * as Dialog from "@radix-ui/react-dialog";
import { MessageSquarePlus, Pencil, Trash2, X } from "lucide-react";
import { useRemoteHost } from "@/components/app/hooks/useRemoteHost";
import { routinesProblem } from "@/components/app/logic/routines/computers";
import { AppMark } from "@/components/app/shared/AppMark";
import { BotAvatar } from "@/components/app/shared/BotAvatar";
import { Button } from "@/components/ui/button";
import { ThreadRow } from "@/components/app/panels/threads/ThreadRow";
import { BotHomeFilesSection } from "@/components/app/panels/settings/bots/BotHomeFilesSection";
import { BotMemorySection } from "@/components/app/panels/settings/bots/BotMemorySection";
import { BotSkillsSection } from "@/components/app/panels/settings/bots/BotSkillsSection";
import { BOT_ORIGIN_LABELS } from "@/components/app/constants/botOrigins";
import { BotInfoSection } from "./BotInfoSection";
import { BotRoutinesSection } from "./routines/BotRoutinesSection";
import type { BotInfo, BotInfoPanelProps } from "@/components/app/types/botNavigation.types";

const RECENT_THREADS = 5;

/**
 * A side panel, opened from bots' faces and names across the app: who the bot (or Nora) is, the model it runs on, its instructions and notes, and its recent threads and groups.
 * Non-modal so the rest of the window stays usable; opening a thread from here keeps the panel open.
 */
function detailsOf(info: BotInfo): readonly (readonly [string, string])[] {
  const threads = ["Threads", `${info.item.threads.length} in this workspace`] as const;
  if (info.kind === "nora") return [["Chat model", info.item.model ?? "Automatic"], ["Available", "Everywhere"], threads];
  const { bot: { bot, origin, overrides }, provider } = info;
  return [
    ["Model", `${provider} · ${modelName(bot.binding.model)}${bot.binding.reasoning ? ` · ${bot.binding.reasoning} reasoning` : ""}`],
    ["Available", `${BOT_ORIGIN_LABELS[origin]}${overrides.length ? ` (overrides ${overrides.map((entry) => BOT_ORIGIN_LABELS[entry].toLocaleLowerCase()).join(" and ")})` : ""}`],
    threads
  ];
}

export function BotInfoPanel({ info, workspace, workspaces, now, onStart, onOpen, openerFor, onTogglePin, onEdit, onDelete, onClose }: BotInfoPanelProps) {
  const { item } = info;
  // Home files, skills and notes are read from this computer.
  const remote = useRemoteHost();
  const details = detailsOf(info);
  const threadRow = (row: (typeof item.threads)[number]) => <ThreadRow key={row.id} row={row} now={now} workspace={null} request={null} onOpen={onOpen} onTogglePin={onTogglePin} />;
  return <Dialog.Root open modal={false} onOpenChange={(open) => { if (!open) onClose(); }}>
    <Dialog.Portal>
      <Dialog.Content aria-describedby={undefined} onInteractOutside={(event) => event.preventDefault()} onOpenAutoFocus={(event) => event.preventDefault()}
        className="fixed bottom-0 right-0 top-0 z-[29990] flex w-[min(480px,100vw)] flex-col border-l bg-card shadow-panel outline-none">
        <div className="flex items-start gap-3 px-5 pb-4 pt-5">
          {item.avatar ? <BotAvatar avatar={item.avatar} state={item.state} size={52} label={item.name} />
            : <AppMark className="size-[52px] shrink-0" />}
          <div className="min-w-0 flex-1">
            <Dialog.Title className="truncate text-base font-semibold">{item.name}</Dialog.Title>
            {item.role && <p className="text-sm text-muted-foreground">{item.role}</p>}
          </div>
          <Dialog.Close asChild><Button type="button" variant="ghost" size="icon" className="size-8 shrink-0" aria-label="Close bot info"><X className="size-4" aria-hidden="true" /></Button></Dialog.Close>
        </div>
        <div className="flex gap-2 px-5 pb-4">
          <Button type="button" size="sm" className="gap-1.5" disabled={!workspace} tooltip={!workspace ? "Open a workspace to message bots" : undefined} onClick={onStart}><MessageSquarePlus className="size-3.5" aria-hidden="true" />Message</Button>
          {info.kind === "bot" && <>
            <Button type="button" variant="ghost" size="sm" className="gap-1.5" onClick={onEdit}><Pencil className="size-3.5" aria-hidden="true" />Edit</Button>
            <Button type="button" variant="ghost" size="sm" className="ml-auto gap-1.5 text-destructive hover:text-destructive" onClick={onDelete}>
              <Trash2 className="size-3.5" aria-hidden="true" />Delete</Button>
          </>}
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto">
          <BotInfoSection title="Details">
            <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1.5 text-sm">
              {details.map(([label, value]) => <div key={label} className="contents"><dt className="text-muted-foreground">{label}</dt><dd className="break-words">{value}</dd></div>)}
            </dl>
          </BotInfoSection>
          {!remote && info.kind === "bot" && <section className="border-t px-5 py-4">
            <BotHomeFilesSection botId={info.bot.bot.id} workspaceId={workspace?.id ?? null} />
          </section>}
          {!remote && info.kind === "bot" && <section className="border-t px-5 py-4">
            <BotSkillsSection botId={info.bot.bot.id} workspaceId={workspace?.id ?? null} />
          </section>}
          {info.kind === "bot" && (remote && !remote.offers.routines
            ? <BotInfoSection title="Routines"><p className="text-xs text-muted-foreground">{routinesProblem(remote)}</p></BotInfoSection>
            : <BotRoutinesSection bot={info.bot.bot} workspaces={workspaces} currentWorkspace={workspace} openerFor={openerFor} />)}
          {!remote && <section className="border-t px-5 py-4">
            <BotMemorySection botId={item.id} botName={item.name} scope={{ kind: "all", workspaces, currentWorkspace: workspace }} disabled={false} />
          </section>}
          <BotInfoSection title={info.kind === "nora" ? "Recent threads" : "Recent work"}>
            {item.threads.length ? <div className="space-y-0.5">{item.threads.slice(0, RECENT_THREADS).map((row) => threadRow({ ...row, bot: null, providerKind: null }))}</div>
              : <p className="text-sm text-muted-foreground">No threads with {item.name} yet.</p>}
          </BotInfoSection>
          {info.kind === "bot" && info.groups.length > 0 && <BotInfoSection title="Groups">
            <div className="space-y-0.5">{info.groups.map(threadRow)}</div>
          </BotInfoSection>}
        </div>
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>;
}
