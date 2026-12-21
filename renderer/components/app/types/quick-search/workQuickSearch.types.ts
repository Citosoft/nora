import type { LoopDefinition } from "@shared/appTypes";
import type { AppSummary } from "@shared/types/apps/apps.types";
import type { ThreadNavigationRow } from "../thread-workspace/ports.types";
import type { WorkspaceQuickSearchDocumentSource } from "../titlebarWorkspaceSearch.types";
import type { HomeBot } from "../work-home/workHome.types";

/** What the Work palette searches: the user's conversations, bots, apps, automations and documents. */
export interface WorkQuickSearchSource {
  threads: readonly ThreadNavigationRow[];
  bots: readonly HomeBot[];
  apps: readonly Pick<AppSummary, "id" | "name">[];
  automations: readonly Pick<LoopDefinition, "id" | "name" | "description">[];
  notes: readonly WorkspaceQuickSearchDocumentSource[];
}

export type WorkQuickSearchGroupId = "do" | "threads" | "bots" | "apps" | "automations" | "documents";

export type WorkQuickSearchPick =
  | { kind: "ask"; text: string }
  | { kind: "bot"; botId: string; text: string }
  | { kind: "thread"; row: ThreadNavigationRow }
  | { kind: "app"; appId: string }
  | { kind: "automation"; definitionId: string }
  | { kind: "note"; projectId: string; path: string };
