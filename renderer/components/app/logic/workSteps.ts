import type { ToolActivity } from "@shared/types/conversation/contracts.types";

// Count actions, never inferred results (one search may return many messages).
function completedStep(item: ToolActivity): string {
  switch (item.details?.category) {
    case "search": return "Searched for information";
    case "file": return "Worked with files";
    case "image": return "Worked with images";
    case "agent": return "Asked for help";
    case "wait": return "Waited for a result";
    case "integration": {
      const action = item.label.split("__").at(-1)?.replace(/[_-]/g, " ").toLowerCase();
      if (action && /^(search|list|find) /.test(action)) return "Looked up information";
      if (action && /^(get|read|fetch) (email|message|thread)$/.test(action)) return "Read a message";
      if (action && /^(create|save) (email )?draft$/.test(action)) return "Created a draft";
      return "Used a connected service";
    }
    default: return "Completed a step";
  }
}

export function workSteps(items: readonly ToolActivity[]): string {
  const counts = new Map<string, number>();
  for (const item of items) {
    if (item.state !== "completed") continue;
    const label = completedStep(item);
    counts.set(label, (counts.get(label) ?? 0) + 1);
  }
  const parts = Array.from(counts, ([label, count]) => count === 1 ? label : label === "Completed a step"
    ? `Completed ${count} steps` : `${label} (${count} times)`);
  if (items.some((item) => item.state === "running")) parts.push("Working…");
  return parts.join(" · ") || "Work steps";
}
