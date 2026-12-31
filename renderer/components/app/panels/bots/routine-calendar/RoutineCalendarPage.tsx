import { useMemo, useState } from "react";
import { CalendarDays } from "lucide-react";
import { useOpenRemoteThread } from "@/components/app/hooks/useOpenRemoteThread";
import { useRemoteRuntimes } from "@/components/app/hooks/useRemoteRuntimes";
import { useRoutineCalendars } from "@/components/app/hooks/useRoutineCalendars";
import { useRoutineComputers } from "@/components/app/hooks/useRoutineComputers";
import { useThreadCenterPorts } from "@/components/app/hooks/useThreadCenterPorts";
import { useWorkspaceNavigation } from "@/components/app/hooks/useWorkspaceNavigation";
import { THIS_COMPUTER_ID } from "@/components/app/logic/bot-list/view";
import { calendarDayOf, calendarSpan, calendarTitle, entriesByDay, moveCalendarAnchor } from "@/components/app/logic/routineCalendar";
import { routineOwner } from "@/components/app/logic/routines/computers";
import { BotsHomeTabs } from "@/components/app/panels/bots/BotsHomeTabs";
import { RemoteThreadScope } from "@/components/app/panels/remote-runtimes/RemoteThreadScope";
import { BOTS_HOME_COLUMN_CLASS, BOTS_HOME_SCROLL_CLASS } from "@/components/app/constants/botsHomeLayout";
import { cn } from "@/lib/utils";
import { CalendarRoutineEditor } from "./CalendarRoutineEditor";
import { RoutineCalendarDayList } from "./RoutineCalendarDayList";
import { RoutineCalendarGrid } from "./RoutineCalendarGrid";
import { RoutineCalendarNotices } from "./RoutineCalendarNotices";
import { RoutineCalendarToolbar } from "./RoutineCalendarToolbar";
import type { RemoteHost } from "@/components/app/types/remoteRuntimes.types";
import type { CalendarDay, CalendarRoutineEdit, RoutineCalendarDayEntry, RoutineCalendarEntryActions, RoutineCalendarView } from "@/components/app/types/routineCalendar.types";

/**
 * Every bot's routines on every device on one calendar, in the Bots home: past days show what ran and how it went, later days what
 * the schedules will run. Days and times are on your own clock; each routine's details show its own timezone. It acts on several
 * computers, so it must not be mounted inside a `RemoteThreadScope`; only the editor is, for the computer the routine runs on.
 */
export function RoutineCalendarPage() {
  const { state, store } = useThreadCenterPorts();
  const { hosts } = useRemoteRuntimes();
  const openRemoteThread = useOpenRemoteThread();
  const { preferences: { botList: { hiddenComputers } }, setPreferences } = useWorkspaceNavigation();
  const [view, setView] = useState<RoutineCalendarView>("week");
  const [anchor, setAnchor] = useState<CalendarDay>(() => calendarDayOf(new Date()));
  const [editing, setEditing] = useState<CalendarRoutineEdit | null>(null);
  const [openError, setOpenError] = useState<string | null>(null);
  const span = useMemo(() => calendarSpan(view, anchor), [view, anchor]);
  const every = useRoutineComputers();
  // A lone computer is always shown: with no choice on screen, nothing could bring it back.
  const computers = useMemo(() => every.length > 1 ? every.filter(({ computer }) => !hiddenComputers.includes(computer.id)) : every, [every, hiddenComputers]);
  const { calendars, busy, error, act } = useRoutineCalendars(span, computers);
  const byDay = useMemo(() => entriesByDay(calendars), [calendars]);
  const today = calendarDayOf(new Date());
  const hostOf = (computerId: string): RemoteHost | null => hosts.find(({ runtime }) => runtime.runtimeId === computerId) ?? null;
  const bootOf = (computerId: string) => computerId === THIS_COMPUTER_ID ? state.boot : hostOf(computerId)?.content?.boot ?? null;
  const calendarOf = ({ computer }: RoutineCalendarDayEntry) => calendars.find((entry) => entry.computer.id === computer.id);
  const change = (item: RoutineCalendarDayEntry, kind: "run-now" | "toggle"): void => {
    const source = calendarOf(item)?.source;
    const { id, botId, active } = item.routine.routine;
    if (source) void act(source, kind === "run-now" ? { kind, botId, id } : { kind: "set-active", botId, id, active: !active });
  };
  const openRemote = async (item: RoutineCalendarDayEntry, conversationId: string): Promise<void> => {
    setOpenError(null);
    if (!await openRemoteThread(item.computer.id, conversationId).catch(() => false)) setOpenError(`This thread could not be opened on ${item.computer.name}.`);
  };
  const actions: RoutineCalendarEntryActions = {
    busy, mixed: every.length > 1,
    openerFor: (item, conversationId) => {
      // Another computer's threads may not have been read yet, so whether it is there is only known on opening it.
      if (item.computer.id !== THIS_COMPUTER_ID) return hostOf(item.computer.id)?.content ? () => void openRemote(item, conversationId) : null;
      return state.summaries.some((entry) => entry.conversation.id === conversationId) ? () => { store.openThread(conversationId); } : null;
    },
    editorFor: ({ computer, routine: { routine } }) => {
      const boot = bootOf(computer.id);
      return boot && routineOwner(boot, routine) ? () => setEditing({ routine, computerId: computer.id }) : null;
    },
    routineName: (item, id) => calendarOf(item)?.calendar?.routines.find((entry) => entry.routine.id === id)?.routine.name ?? null,
    onRunNow: (item) => change(item, "run-now"),
    onToggle: (item) => change(item, "toggle")
  };
  const showDay = (day: CalendarDay): void => { setAnchor(day); setView("day"); };
  const loading = calendars.some((entry) => entry.loading);
  const empty = calendars.length > 0 && calendars.every(({ calendar }) => calendar?.routines.length === 0);
  const editingBoot = editing && bootOf(editing.computerId);
  const editingHost = editing && hostOf(editing.computerId);
  const owner = editing && editingBoot && routineOwner(editingBoot, editing.routine);
  const editor = editing && editingBoot && owner && <CalendarRoutineEditor key={`${editing.computerId}/${editing.routine.id}`} bot={owner} routine={editing.routine}
    workspaces={editingBoot.workspaces} onClose={() => setEditing(null)} />;
  // The Bots home's frame, so the tabs stay put when switching pages; the calendar sits in a bordered card inside it.
  return <section aria-label="Routines calendar" className={cn(BOTS_HOME_SCROLL_CLASS, "flex flex-col overflow-hidden")}>
    <div className={cn(BOTS_HOME_COLUMN_CLASS, "min-h-0 flex-1 pb-6 sm:pb-10")}>
      <header className="space-y-4 pb-4">
        <BotsHomeTabs page="routines" />
        <div className="flex items-center gap-2"><CalendarDays className="size-5 text-muted-foreground" aria-hidden="true" /><h1 className="text-xl font-semibold tracking-tight">Routines</h1></div>
      </header>
      <RoutineCalendarNotices calendars={calendars} errors={[error, openError]} />
      {empty && <p className="mb-3 text-xs text-muted-foreground">No routines yet. Ask Nora to set one up, or open a bot's info from the Bots sidebar and use Add routine to give it scheduled work.</p>}
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-lg border bg-card">
        <RoutineCalendarToolbar title={calendarTitle(view, anchor, span.days)} computers={every.map(({ computer }) => computer)} hiddenComputers={hiddenComputers}
          onHiddenComputersChange={(hidden) => setPreferences((current) => ({ ...current, botList: { ...current.botList, hiddenComputers: hidden } }))} view={view} onViewChange={setView}
          onMove={(delta) => setAnchor((current) => moveCalendarAnchor(view, current, delta))} onToday={() => setAnchor(today)} />
        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto" aria-busy={loading}>
          {view === "day" ? <RoutineCalendarDayList items={byDay.get(anchor) ?? []} {...actions} />
            : <RoutineCalendarGrid days={span.days} byDay={byDay} today={today} month={view === "month" ? anchor : null} onShowDay={showDay} {...actions} />}
        </div>
      </div>
    </div>
    {editor && (editingHost?.content ? <RemoteThreadScope key={editingHost.runtime.runtimeId} host={editingHost} content={editingHost.content}>{editor}</RemoteThreadScope> : editor)}
  </section>;
}
