/**
 * How a runtime exposes interactive structured questions to Nora:
 * - Named tool (`request_user_input`, `AskUserQuestion`) when the runtime's tool name is fixed.
 * - `"acp-elicitation"` for ACP runtimes whose question/form tool varies by agent and reaches Nora via ACP `elicitation/create` (or Cursor's question extension).
 */
export type QuestionTool = "request_user_input" | "AskUserQuestion" | "acp-elicitation";
