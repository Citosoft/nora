import type { LoopDefinition } from "@shared/appTypes";
import type { InboxItem, InboxTarget } from "@shared/types/inbox/inbox.types";
import type { BotNavigationItem } from "../botNavigation.types";
import type { ThreadNavigationRow } from "../thread-workspace/ports.types";

/** A bot as Home lists it: the avatar is null for Nora, which keeps the app mark. */
export type HomeBot = Pick<BotNavigationItem, "id" | "name" | "avatar">;

/** What opening a Home entry does: an inbox target (workflow, connectors, app) or a thread row. */
export type WorkHomeOpen =
  | { kind: "inbox"; target: InboxTarget }
  | { kind: "thread"; row: ThreadNavigationRow };

export type NeedsYouSource = "workflow" | "connector" | "alert" | "thread";

/** One thing waiting on the user, in plain language. Organisation approvals and thread questions have their own inline rows. */
export interface NeedsYouCard {
  id: string;
  title: string;
  detail: string | null;
  source: NeedsYouSource;
  waitingSince: string;
  open: WorkHomeOpen;
}

export interface NeedsYouModel {
  cards: readonly NeedsYouCard[];
  approvals: readonly Extract<InboxItem, { kind: "org-approval" }>[];
  /** Entries past the cap; they stay in the Inbox. */
  hidden: number;
}

export type WorkingNowOwner = { kind: "bot"; bot: HomeBot } | { kind: "nora" };

export interface WorkingNowRow {
  id: string;
  title: string;
  owner: WorkingNowOwner;
  startedAt: string;
  open: WorkHomeOpen;
}

/** The command bar's reading of what has been typed. */
export type CommandBarIntent =
  | { kind: "ask"; text: string }
  | { kind: "bot"; botId: string; text: string }
  | { kind: "automation"; definitionId: string };

export type CommandBarSuggestion =
  | { kind: "bot"; id: string; label: string; bot: HomeBot }
  | { kind: "automation"; id: string; label: string };

export interface CommandBarState {
  /** Suggestions for the `@` or `/` token being typed; empty for plain text. */
  suggestions: readonly CommandBarSuggestion[];
  /** What Enter does with no suggestion highlighted; null when the input cannot be submitted. */
  intent: CommandBarIntent | null;
}

export interface CommandBarContext {
  bots: readonly HomeBot[];
  definitions: readonly Pick<LoopDefinition, "id" | "name">[];
}

/** Everything Work Home renders and can do for one workspace. */
export interface WorkHomeModel {
  greeting: string;
  needsYou: NeedsYouModel;
  working: readonly WorkingNowRow[];
  commandBar: CommandBarContext;
  /** Shown instead of the sections until an AI account is connected. */
  needsAiAccount: boolean;
  actions: WorkActions;
  open(entry: WorkHomeOpen): void;
}

/** What picking something on a Work surface does; shared by Home and the quick search palette. */
export interface WorkActions {
  /** Opens a new thread with Nora, text ready to send. */
  ask(text: string): void;
  /** Opens a thread with this bot, text ready to send when given. */
  askBot(botId: string, text: string): void;
  openThread(row: ThreadNavigationRow): void;
  openTarget(target: InboxTarget): void;
  openApp(appId: string): void;
  /** Opens a document in the Documents tool. */
  openDocument(path: string): void;
  /** Opens run setup for a workflow in this workspace. */
  runAutomation(definitionId: string): void;
}
