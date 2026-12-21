import type { Experience, RoleId } from "@shared/types/personalization/roles.types";
import { WORKSPACE_TOOLS } from "@/components/app/constants/workspaceTools";
import type { WorkspaceToolId, WorkspaceToolItem, WorkspaceToolPinPlacement } from "@/components/app/types/workspaceNavigation.types";

/** Tools pinned to the sidebar rail before you pin or unpin any yourself; tools a workspace lacks (such as MRs outside Git) drop out. */
const ROLE_WORKSPACE_TOOL_PINS: Readonly<Record<RoleId, readonly WorkspaceToolId[]>> = {
  developer: ["files", "terminals", "merge-requests", "issues", "browser"],
  designer: ["browser", "documents", "library"],
  product: ["tasks", "issues", "documents", "workflows"],
  writing: ["documents", "library"],
  research: ["browser", "library", "documents"],
  operations: ["tasks", "workflows", "documents"],
  general: ["documents", "tasks", "browser"],
  custom: ["documents", "tasks", "browser"]
};
const UNSET_ROLE_PINS: readonly WorkspaceToolId[] = ["files", "terminals", "browser", "documents", "library"];

export function defaultWorkspaceToolPins(role: RoleId | null): readonly WorkspaceToolId[] {
  return role ? ROLE_WORKSPACE_TOOL_PINS[role] : UNSET_ROLE_PINS;
}

export function workspaceToolItems(tools: readonly WorkspaceToolId[], experience: Experience = "developer"): WorkspaceToolItem[] {
  return tools.flatMap((id) => {
    const item = WORKSPACE_TOOLS.find((tool) => tool.id === id);
    if (!item) return [];
    return experience === "work" && id === "documents" ? { ...item, label: "Knowledge" } : item;
  });
}

export function workspaceToolLabels(tools: readonly WorkspaceToolId[], experience: Experience = "developer"): string[] {
  return workspaceToolItems(tools, experience).map((tool) => tool.label);
}

const workTools = {
  worktrees: false, "merge-requests": false, issues: false, files: false, documents: true,
  library: true, tasks: true, terminals: false, browser: true, workflows: true
} satisfies Record<WorkspaceToolId, boolean>;

export function availableWorkspaceTools(git: boolean, experience: Experience = "developer"): WorkspaceToolId[] {
  if (experience === "work") return WORKSPACE_TOOLS.filter(({ id }) => workTools[id]).map(({ id }) => id);
  return [...(git ? ["worktrees", "merge-requests", "issues"] as const : []), "files", "documents", "library", "tasks", "terminals", "browser", "workflows"];
}

/** Saved pins win once you've pinned or unpinned anything in a workspace; until then the role's defaults apply. */
export function workspaceToolPins(available: readonly WorkspaceToolId[], saved: readonly WorkspaceToolId[] | undefined, defaults: readonly WorkspaceToolId[]): WorkspaceToolId[] {
  return [...new Set(saved ?? defaults)].filter((tool) => available.includes(tool));
}

export function toggleWorkspaceToolPin(pins: readonly WorkspaceToolId[], tool: WorkspaceToolId): WorkspaceToolId[] {
  return pins.includes(tool) ? pins.filter((entry) => entry !== tool) : [...new Set([...pins, tool])];
}

export function reorderWorkspaceToolPins(
  pins: readonly WorkspaceToolId[],
  source: WorkspaceToolId,
  target: WorkspaceToolId,
  placement: WorkspaceToolPinPlacement
): WorkspaceToolId[] {
  const unique = [...new Set(pins)];
  if (source === target || !unique.includes(source) || !unique.includes(target)) return unique;
  const withoutSource = unique.filter((entry) => entry !== source);
  const targetIndex = withoutSource.indexOf(target);
  const insertIndex = placement === "before" ? targetIndex : targetIndex + 1;
  return [
    ...withoutSource.slice(0, insertIndex),
    source,
    ...withoutSource.slice(insertIndex)
  ];
}

/** Whether dropping `source` before or after `target` changes the visible rail order. */
export function wouldWorkspaceToolPinMoveChangeOrder(
  visiblePins: readonly WorkspaceToolId[],
  source: WorkspaceToolId,
  target: WorkspaceToolId,
  placement: WorkspaceToolPinPlacement
): boolean {
  const next = reorderWorkspaceToolPins(visiblePins, source, target, placement);
  return next.length === visiblePins.length && next.some((tool, index) => tool !== visiblePins[index]);
}
