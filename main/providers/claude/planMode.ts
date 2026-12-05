import { isBotOrChatThread } from "@shared/conversations/accountExtras";
import type { Conversation } from "@shared/types/conversation/contracts.types";

/**
 * General-task plan-mode workflow body for non-coding Claude threads (bot chats and non-repository workspaces).
 * The Claude Code CLI wraps this string with its read-only enforcement preamble and ExitPlanMode protocol footer.
 */
export const GENERAL_TASK_PLAN_MODE_INSTRUCTIONS = [
  "You are planning a general task rather than a code-implementation workflow.",
  "1. Understand the goal, constraints, and desired deliverable.",
  "2. Use read-only tools as needed to gather context, inspect referenced materials, or research relevant facts.",
  "3. If key requirements or preferences are genuinely ambiguous, ask concise clarifying questions before finalizing the plan.",
  "4. Present a clear, ordered step-by-step plan covering the approach, concrete actions, and expected outcome without assuming code edits, builds, or tests unless the user asked for them."
].join("\n");

/**
 * Returns general-task `planModeInstructions` for non-coding threads (bot/chat threads or non-repository workspaces),
 * or `undefined` for repository coding and app-builder threads so Claude Code keeps its default coding plan workflow.
 */
export function claudePlanModeInstructions(
  conversation: Pick<Conversation, "bot" | "group" | "direct" | "chatBranch" | "workspace" | "source">
): string | undefined {
  if (conversation.source?.kind === "app") return undefined;
  if (isBotOrChatThread(conversation) || conversation.workspace.versionControl === "none") {
    return GENERAL_TASK_PLAN_MODE_INSTRUCTIONS;
  }
  return undefined;
}
