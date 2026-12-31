import type { MovedBotDraft } from "./botEditor.types";
import type { ReactNode } from "react";
import type { BotTemplate, EffectiveBot, GroupRequest } from "@shared/types/bots/bots.types";
import type { RemoteRuntime } from "@shared/types/remote-access/remoteRuntimes.types";
import type { BotNavigationItem } from "./botNavigation.types";
import type { RemoteHost } from "./remoteRuntimes.types";
import type { ThreadNavigationRow } from "./thread-workspace/ports.types";
import type { WorkThreadVisibility } from "./thread-workspace/navigation.types";
import type { ThreadWorkspaceSnapshot } from "./thread-workspace/state.types";

export type BotListGrouping = "computer" | "workspace" | "activity" | "none";
export type BotListActivity = "needs-you" | "working" | "unread" | "quiet";
/** How the Bots sidebar and Bots home are filtered, grouped and sorted; saved with the sidebar preferences. */
export interface BotListView {
  /** Computers left out, by ID, so one added later shows by itself. */
  hiddenComputers: string[];
  offline: "show" | "hide";
  /** Whether bots kept in one workspace are listed for every workspace, or only each computer's chosen one. */
  workspaces: "all" | "chosen";
  show: "all" | Exclude<BotListActivity, "quiet">;
  grouping: BotListGrouping;
  sort: "name" | "recent";
  /** IDs of sections folded away. */
  folded: string[];
}
/** A computer as the list shows it. */
export interface BotComputer {
  id: string;
  name: string;
  environment: RemoteRuntime["environment"];
  /** What is wrong with the connection, in a word or two; null while it works. */
  status: string | null;
  online: boolean;
}
/** A bot on one computer. The same bot ID can be on several. */
export interface PlacedBot {
  key: string;
  computer: BotComputer;
  item: BotNavigationItem;
  /** Where its chat opens; null when the computer has no workspace to open it in. */
  workspaceId: string | null;
  /** The one workspace it belongs to; null for bots available everywhere. */
  home: { id: string; name: string } | null;
  lastActiveAt: string;
}
export interface ComputerBots {
  computer: BotComputer;
  /** False until its bots have been read once. */
  read: boolean;
  bots: readonly PlacedBot[];
  groupChats: readonly ThreadNavigationRow[];
}
export interface ComputerBotsInput {
  computer: BotComputer;
  state: ThreadWorkspaceSnapshot;
  /** The computer's chosen workspace. */
  workspaceId: string | null;
  workspaces: BotListView["workspaces"];
  visibility: WorkThreadVisibility;
  /** Nora's chat model on this computer. Null for the others, whose Noras are left out: there is one Nora, the one here. */
  nora: { model: string | null } | null;
}
export interface BotListSection {
  id: string;
  /** Null for a lone Nora, which needs no heading. */
  label: string | null;
  computer: BotComputer | null;
  bots: readonly PlacedBot[];
}
export interface BotListArrangement {
  sections: readonly BotListSection[];
  groupChats: readonly { computer: BotComputer; rows: readonly ThreadNavigationRow[] }[];
  /** Computers whose bots cannot be listed yet and have no section saying so. */
  unread: readonly BotComputer[];
  /** Whether more than one computer is listed, so each bot says where it is. */
  mixed: boolean;
  /** How many bots are listed and from where, e.g. "7 bots on all devices". */
  summary: string;
  /** Why nothing is listed; null when something is. */
  empty: "no-devices" | "no-matches" | null;
}
export interface BotListActions {
  message(bot: PlacedBot): void;
  openRow(computer: BotComputer, row: ThreadNavigationRow): void;
  togglePin(computer: BotComputer, row: ThreadNavigationRow): void;
  setSettled(computer: BotComputer, row: ThreadNavigationRow, settled: boolean): void;
  rename(computer: BotComputer, row: ThreadNavigationRow, title: string): Promise<void>;
  discardDraft(computer: BotComputer, row: ThreadNavigationRow): void;
  showThreads(bot: PlacedBot): void;
  showInfo(bot: PlacedBot): void;
  edit(bot: PlacedBot): void;
  remove(bot: PlacedBot): void;
  newBot(computer: BotComputer): void;
}
export interface BotListProps {
  computers: readonly ComputerBots[];
  view: BotListView;
  onViewChange(change: Partial<BotListView>): void;
  query: string;
  collapsed: boolean;
  actions: BotListActions;
  /** Starts a group on the chosen computer; absent where it has too few bots or no workspace. */
  onNewGroup?: () => void;
}
export interface BotListSectionViewProps {
  section: BotListSection;
  mixed: boolean;
  now: number;
  folded: boolean;
  /** Keys of bots whose threads are listed. */
  expanded: ReadonlySet<string>;
  onFold(): void;
  onToggle(key: string): void;
  actions: BotListActions;
}
export interface BotListGroupChatsProps extends Pick<BotListArrangement, "groupChats" | "mixed"> { now: number; actions: BotListActions; }
/** What the list says when a computer cannot be read yet or nothing is left to show. */
export interface BotListNoticesProps extends Pick<BotListArrangement, "unread" | "empty"> { view: BotListView; onViewChange(change: Partial<BotListView>): void; }
export interface BotListRailProps { bots: readonly PlacedBot[]; mixed: boolean; onMessage(bot: PlacedBot): void; }
export interface BotListHeadingProps { label: string; count?: number; folded?: boolean; onFold?(): void; icon?: ReactNode; status?: string | null; children?: ReactNode; }
export interface BotListViewOptionsProps { computers: readonly BotComputer[]; view: BotListView; onChange(change: Partial<BotListView>): void; }
export interface ComputerChecklistProps { computers: readonly BotComputer[]; hidden: readonly string[]; onChange(hidden: string[]): void; }
/** Where a row's bot is, when the list around it does not already say. */
export interface BotPlaceProps { computer: BotComputer | null; workspaceName: string | null; }

/** A dialog acting on one computer's bots; `key` makes each opening a fresh one. */
export type BotListDialog = { key: number; computerId: string; workspaceId: string | null } & (
  | { kind: "show" | "edit" | "remove"; botId: string }
  | { kind: "new-bot"; template: BotTemplate | null; moved: MovedBotDraft | null }
  | { kind: "new-group" });
/** Everything a view of the combined list needs; the sidebar and the Bots home share it. */
export interface BotListModel {
  computers: readonly ComputerBots[];
  view: BotListView;
  onViewChange(change: Partial<BotListView>): void;
  actions: BotListActions;
  error: string | null;
  /** Opens the bot editor for the chosen computer, from a template when one is given. */
  newBot(template?: BotTemplate | null): void;
  /** Starts a group on the chosen computer; absent where it is offline, has too few bots or no workspace. */
  newGroup?: () => void;
  dialogs: BotListDialogsProps;
}
/** The Bots home: the computer on screen, or null for this one. */
export interface BotsHomeProps { remote: RemoteHost | null; }
export interface BotHomeSectionProps { section: BotListSection; mixed: boolean; actions: BotListActions; }
export interface BotHomeCardProps { bot: PlacedBot; place: BotPlaceProps; actions: BotListActions; }
/** `Omit` that keeps each case of the union apart. */
export type BotListDialogRequest = BotListDialog extends infer Dialog ? Dialog extends BotListDialog ? Omit<Dialog, "key"> : never : never;
export interface BotListDialogsProps {
  dialog: BotListDialog | null;
  /** The computer it is for; null for this one. */
  host: RemoteHost | null;
  /** Brings that computer's workspace on screen before something in it opens. */
  onEnter(): void;
  onCreateGroup(group: GroupRequest): void;
  /** Carries an unfinished new bot to another device; null is this one. */
  onMoveNewBot(runtimeId: string | null, moved: MovedBotDraft): void;
  onClose(): void;
}
export interface BotListDialogBodyProps extends Omit<BotListDialogsProps, "dialog" | "host"> { dialog: BotListDialog; }
export interface OpenBotActionProps { action: "show" | "edit" | "remove"; botId: string; }
/** Bots of one computer with where each is kept, before threads are matched to them. */
export interface ScopedBot { entry: EffectiveBot; home: PlacedBot["home"]; }
