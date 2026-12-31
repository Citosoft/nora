import type { ThreadInsightsSectionDefinition } from "@/components/app/types/threadInsights.types";

/** Menu order matches the order the sections render in the panel. */
export const THREAD_INSIGHTS_SECTIONS: readonly ThreadInsightsSectionDefinition[] = [
  { id: "overview", label: "Overview" },
  { id: "pinned", label: "Pinned messages" },
  { id: "ide", label: "Open in IDE" },
  { id: "run", label: "Run dev server" },
  { id: "subagents", label: "Subagents" },
  { id: "changes", label: "Reviewed changes" },
  { id: "outputs", label: "Outputs" },
  { id: "web-sources", label: "Web sources" },
  { id: "branch", label: "Branch changes" },
  { id: "connectors", label: "Connectors" },
  { id: "nora-connectors", label: "Nora connectors" },
  { id: "skills", label: "Skills" }
];
