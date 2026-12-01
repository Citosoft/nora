import { TASK_IMPORT_ITEM_SHAPE } from "@shared/tasks/importSources";
import type {
  TaskImportPromptInput,
  TaskImportScheduleOption,
  TaskImportSchedulePreset
} from "@/components/app/types/tasks/importDialog.types";

export const TASK_IMPORT_SCHEDULE_OPTIONS: readonly TaskImportScheduleOption[] = [
  { id: "ask", label: "Decide in chat", summary: "Confirm the mapping first, then choose manual or scheduled sync", intervalMinutes: null },
  { id: "manual", label: "Manual one-click sync", summary: "Save the direct MCP source for one-click sync in the Tasks hub (no LLM)", intervalMinutes: null },
  { id: "15m", label: "Every 15 minutes", summary: "Direct MCP sync every 15 minutes without an LLM", intervalMinutes: 15 },
  { id: "60m", label: "Every hour", summary: "Direct MCP sync every hour without an LLM", intervalMinutes: 60 },
  { id: "360m", label: "Every 6 hours", summary: "Direct MCP sync every 6 hours without an LLM", intervalMinutes: 360 },
  { id: "1440m", label: "Daily", summary: "Direct MCP sync once a day without an LLM", intervalMinutes: 1440 }
];

const SCHEDULE_DIRECTIVES: Readonly<Record<Exclude<TaskImportSchedulePreset, "ask">, string>> = {
  manual: "manual one-click sync (`interval_minutes: null`)",
  "15m": "automatic sync every 15 minutes (`interval_minutes: 15`)",
  "60m": "automatic hourly sync (`interval_minutes: 60`)",
  "360m": "automatic sync every 6 hours (`interval_minutes: 360`)",
  "1440m": "automatic daily sync (`interval_minutes: 1440`)"
};

export function buildTaskImportPrompt(input: TaskImportPromptInput): string {
  const connectorLines = input.connectors
    .map((connector) => `- ${connector.name} (connector_id: ${connector.id})`)
    .join("\n");
  const trimmedInstructions = input.instructions.trim();

  const sections: string[] = [
    `Import tasks into the "${input.workspaceName}" workspace task board using these connectors:\n${connectorLines}`
  ];

  if (trimmedInstructions) {
    sections.push(`What I want to import:\n${trimmedInstructions}`);
  } else {
    sections.push(
      "Start with read-only discovery using list_connector_tools and sample_connector_tool so you see the available tools and exact response JSON shape, and call list_tasks + list_task_import_sources to see existing tasks and board columns. "
      + "Only import items that belong to this workspace. If it is not obvious how the source ties items to it (project, team, repository, label), or which filter, status, or target column to use, ask me concise clarifying questions before importing."
    );
  }

  if (input.schedulePreset === "ask") {
    sections.push(
      `Once we agree on the right connector tool, arguments, and mapping, save it with save_task_import_source (using a JSONata select returning ${TASK_IMPORT_ITEM_SHAPE} and sync_now: true) so Nora runs the import and any future syncs directly via MCP without needing a model. `
      + "Ask me whether I want it on an automatic interval or manual one-click sync."
    );
  } else {
    sections.push(
      `Make this repeatable as a direct-MCP integration (no LLM on repeat): once we confirm the exact tool, arguments, and mapping, `
      + `call save_task_import_source with ${SCHEDULE_DIRECTIVES[input.schedulePreset]}, a JSONata select returning ${TASK_IMPORT_ITEM_SHAPE}, and sync_now: true so Nora runs the initial import and handles every future sync directly.`
    );
  }

  return sections.join("\n\n");
}
