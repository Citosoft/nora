import type { ConversationSummary } from "@shared/types/conversation/queries.types";
import type { ComputerReport, ComputerReports } from "@/types/dashboard.types";
import { isUnfinished, waitingRequestCount } from "./chatSections";
import { deriveExecutionState } from "./executionState";

export function reportChats(summaries: readonly ConversationSummary[]): Extract<ComputerReport, { status: "online" }> {
  const running = summaries.filter((summary) => isUnfinished(summary) && deriveExecutionState(summary).tone !== "attention").length;
  return { status: "online", needsYou: waitingRequestCount(summaries), running };
}

export const needsYouLabel = (count: number): string => `${count} ${count === 1 ? "needs" : "need"} you`;

/** One line for every linked computer; `runtimeIds` is null while the list is loading. Reports from removed computers are ignored. */
export function dashboardHeadline(reports: ComputerReports, runtimeIds: readonly string[] | null): string {
  if (!runtimeIds) return "Finding your computers…";
  if (!runtimeIds.length) return "Connect a computer to get started";
  const current = runtimeIds.map((id): ComputerReport => reports[id] ?? { status: "checking" });
  const online = current.flatMap((report) => report.status === "online" ? [report] : []);
  const needsYou = online.reduce((sum, report) => sum + report.needsYou, 0);
  const running = online.reduce((sum, report) => sum + report.running, 0);
  if (needsYou || running) return [needsYou ? needsYouLabel(needsYou) : null, running ? `${running} running` : null].filter(Boolean).join(" · ");
  if (current.some((report) => report.status === "checking")) return "Checking your computers…";
  if (!online.length) return current.length === 1 ? "Your computer is offline" : "Your computers are offline";
  return "Nothing needs you right now";
}

/** Whether a report changes nothing, so cards updating don't re-render the whole dashboard. */
export function sameReport(left: ComputerReport | undefined, right: ComputerReport): boolean {
  if (!left || left.status !== right.status) return false;
  return left.status !== "online" || right.status !== "online" || (left.needsYou === right.needsYou && left.running === right.running);
}
