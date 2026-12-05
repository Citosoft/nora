import type { BotKnowledgeMimeKind } from "@shared/types/bots/home.types";

export const BOT_KNOWLEDGE_KIND_LABELS: Readonly<Record<BotKnowledgeMimeKind, string>> = {
  markdown: "Markdown",
  text: "Text",
  json: "Structured data",
  csv: "Table",
  code: "Code",
  pdf: "PDF"
};
