import type { RoutineOwner } from "@/components/app/types/botRoutines.types";
import type { BotRoutineRequest } from "@shared/ipc/types/botRoutineGateway.types";
import type { NativeWorkspace } from "@shared/types/personalization/workspaces.types";
import type { BotComputer } from "./botList.types";
import type { RoutineComputer, RoutineSource } from "./routineSource.types";
import type { Routine, RoutineCalendar, RoutineCalendarEntry, RoutineCalendarRoutine } from "@shared/types/bots/routines.types";

export type RoutineCalendarView = "month" | "week" | "day";
/** A local calendar date, "YYYY-MM-DD", on the viewer's own clock. */
export type CalendarDay = string;
export interface RoutineCalendarSpan { days: readonly CalendarDay[]; from: string; to: string; }
/** A run on the calendar with its routine and the computer it runs on; `key` tells apart entries whose IDs repeat between computers. */
export interface RoutineCalendarDayEntry { key: string; computer: BotComputer; entry: RoutineCalendarEntry; routine: RoutineCalendarRoutine; }
export interface PlacedRoutineCalendar { computer: BotComputer; calendar: RoutineCalendar | null; }

export interface RoutineCalendarReading {
  calendar: RoutineCalendar | null;
  loading: boolean;
  /** A failed load; the last calendar stays visible beside it. */
  error: string | null;
}
export interface ComputerRoutineCalendar extends RoutineComputer, RoutineCalendarReading {}
export interface RoutineCalendarsState {
  /** One for each computer given, in order. */
  calendars: readonly ComputerRoutineCalendar[];
  busy: boolean;
  /** Why the last change failed. */
  error: string | null;
  act(source: RoutineSource, request: BotRoutineRequest): Promise<void>;
}

export interface RoutineCalendarEntryActions {
  /** Opens the thread a past run worked in, or null when it cannot be opened from this window. */
  openerFor(item: RoutineCalendarDayEntry, conversationId: string): (() => void) | null;
  /** Opens the routine's editor, or null when its bot is no longer available. */
  editorFor(item: RoutineCalendarDayEntry): (() => void) | null;
  /** The name of a routine on the same computer, so a chained routine names the one it runs after. */
  routineName(item: RoutineCalendarDayEntry, id: string): string | null;
  onRunNow(item: RoutineCalendarDayEntry): void;
  onToggle(item: RoutineCalendarDayEntry): void;
  /** Whether several computers are on the calendar, so each entry says where it runs. */
  mixed: boolean;
  busy: boolean;
}
export interface RoutineCalendarEntryChipProps extends RoutineCalendarEntryActions { item: RoutineCalendarDayEntry; detailed?: boolean; }
export interface RoutineCalendarGridProps extends RoutineCalendarEntryActions {
  days: readonly CalendarDay[];
  byDay: ReadonlyMap<CalendarDay, readonly RoutineCalendarDayEntry[]>;
  today: CalendarDay;
  /** The month a month grid shows; days of the months beside it are dimmed. */
  month: CalendarDay | null;
  onShowDay(day: CalendarDay): void;
}
export interface RoutineCalendarDayListProps extends RoutineCalendarEntryActions { items: readonly RoutineCalendarDayEntry[]; }
export interface RoutineCalendarNoticesProps { calendars: readonly ComputerRoutineCalendar[]; errors: readonly (string | null)[]; }
export interface RoutineCalendarToolbarProps {
  title: string;
  /** The devices to choose from; the choice is offered once there is more than one. */
  computers: readonly BotComputer[];
  hiddenComputers: readonly string[];
  onHiddenComputersChange(hidden: string[]): void;
  view: RoutineCalendarView;
  onViewChange(view: RoutineCalendarView): void;
  onMove(delta: -1 | 1): void;
  onToday(): void;
}
/** The Bots home's two pages; the sidebar's Routines button opens the second. */
export type BotsHomePage = "bots" | "routines";
export interface BotsHomeTabsProps { page: BotsHomePage; }
/** The routine being edited from the calendar and the computer it runs on. */
export interface CalendarRoutineEdit { routine: Routine; computerId: string; }
export interface CalendarRoutineEditorProps { bot: RoutineOwner; routine: Routine; workspaces: readonly NativeWorkspace[]; onClose(): void; }
