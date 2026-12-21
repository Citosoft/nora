import type { UsageCategory, UsageTool } from "@shared/types/org-server/usage.types";

// Verbs are matched as whole words inside a connector tool name such as `gmail.send_email` or `hubspot.update_contact`.
const word = (verbs: string): RegExp => new RegExp(`(^|[._-])(${verbs})([._-]|$)`, "i");
const SENDS = word("send|reply|post|forward|publish|draft|notify|message");
const WRITES = word("create|update|upsert|insert|delete|remove|add|set|patch|import|archive|move|assign");

/**
 * What a turn was for, judged only from which tools it used and the kind of thread it ran in (a first heuristic;
 * a model-based classifier can replace it behind this signature). Order matters: the most specific signal wins.
 */
export function categorizeUsage(tools: readonly UsageTool[], origin: string): UsageCategory {
  const connectorTools = tools.filter((tool) => tool.category === "integration" && tool.name !== "integration");
  if (connectorTools.some((tool) => SENDS.test(tool.name))) return "communication";
  if (connectorTools.some((tool) => WRITES.test(tool.name))) return "data";
  if (origin === "task-import") return "automation";
  if (tools.some((tool) => tool.category === "command")) return "coding";
  if (tools.some((tool) => tool.category === "search") || connectorTools.length) return "research";
  if (tools.length === 0 || tools.every((tool) => tool.category === "file")) return "writing";
  return "other";
}
