import type { z } from "zod";
import type { cursorQuestionSchema } from "@main/providers/acp/cursorQuestions";

export type CursorQuestionRequest = z.infer<typeof cursorQuestionSchema>;

export type CursorQuestionOutcome =
  | { outcome: "answered"; answers: { questionId: string; selectedOptionIds: string[] }[] }
  | { outcome: "skipped"; reason: string }
  | { outcome: "cancelled" };
