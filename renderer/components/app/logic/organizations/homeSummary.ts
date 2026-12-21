import type { LibraryItem } from "@shared/types/org-server/library.types";
import type { HomeOrganizationLibraryCounts } from "@/components/app/types/organizations.types";

export function countOrgLibraryItems(items: readonly Pick<LibraryItem, "kind">[]): HomeOrganizationLibraryCounts {
  let bots = 0;
  let workflows = 0;
  let apps = 0;
  for (const item of items) {
    switch (item.kind) {
      case "bot":
        bots += 1;
        break;
      case "workflow":
        workflows += 1;
        break;
      case "app":
        apps += 1;
        break;
    }
  }
  return { total: items.length, bots, workflows, apps };
}

export function formatLibraryBreakdown(counts: HomeOrganizationLibraryCounts): string {
  const parts: string[] = [];
  if (counts.bots > 0) parts.push(`${counts.bots} ${counts.bots === 1 ? "bot" : "bots"}`);
  if (counts.workflows > 0) parts.push(`${counts.workflows} ${counts.workflows === 1 ? "workflow" : "workflows"}`);
  if (counts.apps > 0) parts.push(`${counts.apps} ${counts.apps === 1 ? "app" : "apps"}`);
  return parts.join(" · ");
}
