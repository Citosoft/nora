import { readCommandBar } from "@/components/app/logic/work-home/commandBar";
import type { QuickSearchRow } from "@/components/app/types/quick-search/quickSearch.types";
import type { WorkQuickSearchPick, WorkQuickSearchSource } from "@/components/app/types/quick-search/workQuickSearch.types";
import type { CommandBarContext } from "@/components/app/types/work-home/workHome.types";

type WorkRow = QuickSearchRow<WorkQuickSearchPick>;
const lower = (...parts: readonly (string | null | undefined)[]): string => parts.filter(Boolean).join(" ").toLowerCase();

/** Every searchable row for Work, grouped by `WORK_QUICK_SEARCH_GROUPS` ids and ordered within each group. */
export function buildWorkQuickSearchRows(source: WorkQuickSearchSource): WorkRow[] {
  const threads = [...source.threads].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt) || a.id.localeCompare(b.id)).map<WorkRow>((row) => ({
    key: `thread:${row.id}`, group: "threads", title: row.title, subtitle: [row.bot?.name, row.settled ? "Settled" : null].filter(Boolean).join(" · ") || null,
    searchText: lower(row.title, row.bot?.name), pick: { kind: "thread", row },
    bot: row.bot ? { name: row.bot.name, avatar: row.bot.avatar } : null
  }));
  const bots = source.bots.map<WorkRow>((bot) => ({
    key: `bot:${bot.id}`, group: "bots", title: bot.name, subtitle: "Start a conversation", searchText: lower(bot.name),
    pick: { kind: "bot", botId: bot.id, text: "" }, bot: { name: bot.name, avatar: bot.avatar }
  }));
  const apps = source.apps.map<WorkRow>((app) => ({
    key: `app:${app.id}`, group: "apps", title: app.name, subtitle: null, searchText: lower(app.name), pick: { kind: "app", appId: app.id }
  }));
  const automations = source.automations.map<WorkRow>((automation) => ({
    key: `automation:${automation.id}`, group: "automations", title: automation.name, subtitle: automation.description || "Run this automation",
    searchText: lower(automation.name, automation.description), pick: { kind: "automation", definitionId: automation.id }
  }));
  const documents = source.notes.map<WorkRow>((note) => ({
    key: `note:${note.projectId}:${note.path}`, group: "documents", title: note.title, subtitle: note.projectName,
    searchText: lower(note.title, note.path, note.projectName), pick: { kind: "note", projectId: note.projectId, path: note.path }
  }));
  return [...threads, ...bots, ...apps, ...automations, ...documents];
}

/**
 * The "Do" rows for what is typed, using the same reading as the Home command bar: plain text asks Nora,
 * `@Bot message` asks a bot, `/name` runs an automation, and a half-typed `@` or `/` lists what could follow.
 */
export function workQuickSearchLeadingRows(query: string, context: CommandBarContext): WorkRow[] {
  const { suggestions, intent } = readCommandBar(query, context);
  if (suggestions.length) {
    return suggestions.map<WorkRow>((suggestion) => suggestion.kind === "bot"
      ? { key: `do:bot:${suggestion.id}`, group: "do", title: `Ask ${suggestion.label}`, subtitle: null, searchText: "", pick: { kind: "bot", botId: suggestion.id, text: "" }, bot: suggestion.bot }
      : { key: `do:automation:${suggestion.id}`, group: "do", title: `Run ${suggestion.label}`, subtitle: "Automation", searchText: "", pick: { kind: "automation", definitionId: suggestion.id } });
  }
  if (!intent) return [];
  switch (intent.kind) {
    case "ask": return [{ key: "do:ask", group: "do", title: `Ask Nora: ${intent.text}`, subtitle: null, searchText: "", pick: { kind: "ask", text: intent.text } }];
    case "bot": {
      const bot = context.bots.find((entry) => entry.id === intent.botId);
      return [{ key: `do:bot:${intent.botId}`, group: "do", title: bot ? `Ask ${bot.name}${intent.text ? `: ${intent.text}` : ""}` : "Ask this bot", subtitle: null, searchText: "",
        pick: { kind: "bot", botId: intent.botId, text: intent.text }, bot: bot ? { name: bot.name, avatar: bot.avatar } : null }];
    }
    case "automation": {
      const definition = context.definitions.find((entry) => entry.id === intent.definitionId);
      return [{ key: `do:automation:${intent.definitionId}`, group: "do", title: `Run ${definition?.name ?? "this automation"}`, subtitle: "Automation", searchText: "", pick: { kind: "automation", definitionId: intent.definitionId } }];
    }
  }
}
