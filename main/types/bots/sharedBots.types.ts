import type { RoutineInput } from "@shared/types/bots/routines.types";
import type { PersonalizationRequest } from "@shared/ipc/types/personalizationGateway.types";
import type { BotDefinition, SharedBotSet } from "@shared/types/bots/bots.types";
import type { NativeWorkspace } from "@shared/types/personalization/workspaces.types";
import type { BotHomeStore } from "@main/types/bots/home.types";

/** Shared bot definitions read from each workspace's `.nora/bots` directory. */
export interface SharedBotLibrary {
  list(): SharedBotSet[];
  refresh(workspaces: readonly NativeWorkspace[]): Promise<void>;
  write(workspace: NativeWorkspace, bot: BotDefinition): Promise<void>;
  remove(workspace: NativeWorkspace, botId: string): Promise<void>;
}
export interface BotRequestDeps {
  /** Installs an entire routine set or throws without saving any. */
  createRoutines?(inputs: readonly RoutineInput[]): void;
  /** Called after a brand-new bot has been saved, refreshed, and had its home synced. */
  onBotCreated?(bot: BotDefinition, workspace: NativeWorkspace | null): void;
  /** Why no bot may be created here right now; null when one may. Bots already here can still be edited and deleted. */
  botsPaused?(): string | null;
  workspaces(): NativeWorkspace[];
  library: SharedBotLibrary;
  botHome?: BotHomeStore;
}
export type BotRequest = Extract<PersonalizationRequest, { kind: "save-bot" | "delete-bot" | "set-bot-hidden" | "refresh-bots" }>;
