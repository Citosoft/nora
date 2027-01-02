import type { RuntimeSession } from "@shared/types/remote-access/client/runtimeSession.types";
import type { ConnectedRuntime } from "@/types/connectedRuntime.types";
import type { BotBinding, BotDefinition } from "@shared/types/bots/bots.types";
import type { RemoteBot, RemoteProject, RuntimeInfo } from "@shared/types/remote-access/runtimeApi.types";
import type { SaveRemoteBot } from "@shared/types/remote-access/management.types";

export interface BotEditorProps {
  session: RuntimeSession;
  info: RuntimeInfo | null;
  initial: SaveRemoteBot;
  /** The bot's model; null for a new bot, which starts with the computer's default. */
  binding: BotBinding | null;
  /** Why the model cannot be changed from here, or null. */
  modelLock: string | null;
  projects: readonly RemoteProject[];
  /** Saves and then closes or moves on; a rejection keeps the editor open with the reason. */
  onSave(input: SaveRemoteBot, binding: BotBinding | null): Promise<void>;
  onClose(): void;
}
export interface BotModelRowProps {
  session: RuntimeSession;
  /** Where the bot works, whose agents it can use. */
  workspaceId: string | null;
  /** Null for the computer's default. */
  binding: BotBinding | null;
  busy?: boolean;
  /** Called once the sheet closes, if something changed. */
  onChange(binding: BotBinding): void;
}
export interface BotSettingsData { bots: BotDefinition[]; projects: RemoteProject[]; }

/** What the bot list opens on. */
export type BotDirectoryIntent = { kind: "list" } | CreateBotIntent;
export interface CreateBotIntent { kind: "create"; workspaceId: string | null; }
export type BotEditorIntent = CreateBotIntent | { kind: "edit"; botId: string; scope: RemoteBot["scope"] };
export interface BotEditorHostProps {
  session: RuntimeSession;
  info: RuntimeInfo | null;
  intent: BotEditorIntent;
  onSaved(bot: SaveRemoteBot): void;
  onClose(): void;
}
export interface BotDirectoryProps {
  runtime: ConnectedRuntime;
  runtimeId: string;
  intent: BotDirectoryIntent;
  onIntent(intent: BotDirectoryIntent): void;
}
export interface BotsScreenProps { runtimeId: string; intent: BotDirectoryIntent; inTab?: boolean; }
