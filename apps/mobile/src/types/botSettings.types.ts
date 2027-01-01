import type { RuntimeSession } from "@shared/types/remote-access/client/runtimeSession.types";
import type { ConnectedRuntime } from "@/types/connectedRuntime.types";
import type { BotDefinition } from "@shared/types/bots/bots.types";
import type { RemoteBot, RemoteProject } from "@shared/types/remote-access/runtimeApi.types";
import type { SaveRemoteBot } from "@shared/types/remote-access/management.types";

export interface BotEditorProps {
  initial: SaveRemoteBot;
  projects: readonly RemoteProject[];
  /** Saves and then closes or moves on; a rejection keeps the editor open with the reason. */
  onSave(input: SaveRemoteBot): Promise<void>;
  onClose(): void;
}
export interface BotSettingsData { bots: BotDefinition[]; projects: RemoteProject[]; }

/** What the bot list opens on. */
export type BotDirectoryIntent = { kind: "list" } | CreateBotIntent;
export interface CreateBotIntent { kind: "create"; workspaceId: string | null; }
export type BotEditorIntent = CreateBotIntent | { kind: "edit"; botId: string; scope: RemoteBot["scope"] };
export interface BotEditorHostProps {
  session: RuntimeSession;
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
