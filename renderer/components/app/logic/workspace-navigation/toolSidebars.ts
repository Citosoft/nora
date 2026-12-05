import type { ForgeProvider } from "@shared/appTypes";
import type { SidebarSearchConfig } from "@/components/app/types/toolSidebars.types";
import type { WorkspaceSidebarView } from "@/components/app/types/workspaceNavigation.types";
import type { WorkspaceDocumentKind } from "@/components/app/types/workspaceView.types";

function normalizeQuery(query: string): string {
  return query.trim().toLocaleLowerCase();
}

export function filterBySearchText<T>(
  entries: readonly T[],
  query: string,
  searchableText: (entry: T) => string
): T[] {
  const normalized = normalizeQuery(query);
  if (!normalized) return [...entries];
  return entries.filter((entry) => searchableText(entry).toLocaleLowerCase().includes(normalized));
}

export function formatBrowserTabHost(url: string): string {
  const trimmed = url.trim();
  if (!trimmed || trimmed === "about:blank") return "Blank tab";
  try {
    const parsed = new URL(trimmed);
    const path = parsed.pathname && parsed.pathname !== "/" ? parsed.pathname : "";
    return `${parsed.host}${path}`;
  } catch {
    return trimmed;
  }
}

export function getSidebarSearchConfig(
  viewMode: WorkspaceSidebarView,
  documentKind: WorkspaceDocumentKind,
  forgeProvider: ForgeProvider | null
): SidebarSearchConfig {
  switch (viewMode) {
    case "inbox":
    case "apps":
    case "library":
    case "files":
      return { visible: false, placeholder: "", ariaLabel: "" };
    case "bots":
      return { visible: true, placeholder: "Search bots…", ariaLabel: "Search bots" };
    case "documents":
      return { visible: true, placeholder: `Search ${documentKind}…`, ariaLabel: `Search ${documentKind}` };
    case "terminals":
      return { visible: true, placeholder: "Search terminals…", ariaLabel: "Search terminals" };
    case "browser":
      return { visible: true, placeholder: "Search tabs…", ariaLabel: "Search tabs" };
    case "merge-requests": {
      const noun = forgeProvider === "github" ? "pull requests" : "merge requests";
      return { visible: true, placeholder: `Search ${noun}…`, ariaLabel: `Search ${noun}` };
    }
    case "issues":
      return { visible: true, placeholder: "Search issues…", ariaLabel: "Search issues" };
    case "worktrees":
      return { visible: true, placeholder: "Search worktrees…", ariaLabel: "Search worktrees" };
    case "tasks":
      return { visible: true, placeholder: "Search tasks…", ariaLabel: "Search tasks" };
    case "workflows":
      return { visible: true, placeholder: "Search workflows…", ariaLabel: "Search workflows" };
    case "threads":
    case "mobile":
      return { visible: true, placeholder: "Search threads…", ariaLabel: "Search threads" };
  }
}
