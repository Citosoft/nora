import type { RoutineInput } from "@shared/types/bots/routines.types";
import type { BotDefinition } from "@shared/types/bots/bots.types";
import type { NativeProvider } from "@shared/ipc/types/personalizationGateway.types";
import type { NativeWorkspace } from "@shared/types/personalization/workspaces.types";
import type { BotHomeStore } from "@main/types/bots/home.types";
import type { SharedBotLibrary } from "@main/types/bots/sharedBots.types";
import type { DefaultBindingInput } from "@main/types/execution/defaultBinding.types";

export interface LocalProject { path: string; name: string; }

export interface PersonalizationServiceOptions {
  /** Installs an entire routine set or throws without saving any. */
  createRoutines?(inputs: readonly RoutineInput[]): void;
  /** Why no bot may be created here right now; null when one may. */
  botsPaused?(): string | null;
  /** Called after a brand-new bot has been saved and refreshed (e.g. to trigger its opening DM). */
  onBotCreated?(bot: BotDefinition, workspace: NativeWorkspace | null): void;
  /** Opens Nora's chat in this workspace and has her send her first-load greeting. */
  welcomeNora?(workspace: NativeWorkspace): void;
  cursor(): number;
  environmentId: string;
  providers: readonly NativeProvider[];
  providerCatalog?: DefaultBindingInput["catalog"];
  installProvider?(kind: "claude" | "codex"): Promise<void>;
  /** Re-discovers installed runtimes, registering new ones with the execution host, and returns the current list. */
  refreshProviders?(): Promise<readonly NativeProvider[]>;
  chooseFolder(): Promise<{ path: string; name: string } | null>;
  openFolder(path: string): Promise<void>;
  activateWorkspace?(path: string): Promise<void>;
  /** Null for an unknown project; throws for one this host cannot run threads in. */
  resolveProject?(id: string): LocalProject | null;
  /** Paths of a project's ready worktrees, registered as extra checkouts of its workspace. */
  projectCheckouts?(projectId: string): readonly string[];
  /** Shared workspace bot files; absent where bots are not supported. */
  bots?: SharedBotLibrary;
  /** File-backed bot home store (`SOUL.md`, `MEMORY.md`, `skills/`, etc.). */
  botHome?: BotHomeStore;
  /** Whether Nora's own tool server is running; absent means it is not available here. */
  noraToolsRunning?(): boolean;
}
