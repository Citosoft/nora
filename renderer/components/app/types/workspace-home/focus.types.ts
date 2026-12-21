import type { TodayAgenda } from "../work-home/todayAgenda.types";
import type { InboxState } from "../inbox.types";
import type { BotAvatar } from "@shared/types/bots/bots.types";
import type { ExternalSignalKind, FocusBucket, FocusInput, HomeFocus, HomeFocusCommand, TriageLimits } from "@shared/types/focus/home.types";
import type { InboxTarget } from "@shared/types/inbox/inbox.types";
import type { ThreadNavigationRow } from "../thread-workspace/ports.types";

export type FocusSnoozePreset = "later" | "tomorrow" | "next-week";

export interface FocusBotOption {
  id: string;
  name: string;
  avatar: BotAvatar;
}

export interface FocusItem {
  id: string;
  /** Stable triage source key for persistent Done, Snooze and Not-important actions. */
  key?: string;
  title: string;
  reason: string;
  source: string;
  at: string;
  priority: number;
  bucket?: FocusBucket;
  workspaceId?: string;
  target:
    | { kind: "agenda"; key: string }
    | { kind: "task"; projectId: string; path: string }
    | { kind: "mail"; url: string | null; lookup: string }
    | { kind: "external"; category: ExternalSignalKind; url: string | null }
    | { kind: "row"; row: ThreadNavigationRow }
    | { kind: "inbox"; entry: InboxTarget };
}
export interface ReviewItem extends FocusItem { category: FocusInput["kind"]; }
export interface HomeFocusInput {
  agenda: TodayAgenda;
  rows: readonly ThreadNavigationRow[];
  names: ReadonlyMap<string, string>;
  now: number;
}
export interface HomeFocusState {
  enabled: boolean;
  limits: TriageLimits;
  review: HomeFocus | null;
  loading: boolean;
  refresh(): void;
  sendCommand(cmd: HomeFocusCommand): Promise<void>;
  items: readonly FocusItem[];
  visibleItems: readonly FocusItem[];
  totalHidden: number;
  hideLocal(id: string): void;
  clearLocalHidden(): void;
  state: InboxState;
  onOpenTask(projectId: string, path: string): void;
  createWorkspaceTask(projectId: string, options?: { contextText?: string }): Promise<void>;
}
export interface FocusListProps {
  focus: HomeFocusState;
  names: ReadonlyMap<string, string>;
  now: number;
  defaultWorkspaceId?: string | null;
  botsForWorkspace?: (workspaceId: string) => readonly FocusBotOption[];
  onConnect?: () => void;
  onNewThread?: (workspaceId: string, text: string) => void;
  onDelegateBot?: (workspaceId: string, botId: string, text: string) => void;
  onThread(row: ThreadNavigationRow): void;
}
export interface FocusItemRowProps {
  item: FocusItem;
  now: number;
  workspaceName?: string;
  actionWorkspaceId?: string;
  bots: readonly FocusBotOption[];
  onActivate(target: FocusItem["target"]): void;
  onNewThread?: (workspaceId: string, text: string) => void;
  onDelegateBot?: (workspaceId: string, botId: string, text: string) => void;
  onAddTask?: (workspaceId: string, contextText: string) => void;
  onDone(item: FocusItem): void;
  onSnooze(item: FocusItem, preset: FocusSnoozePreset): void;
  onMute(item: FocusItem): void;
}
