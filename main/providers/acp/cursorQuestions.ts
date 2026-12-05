import { z } from "zod";
import type { CursorQuestionOutcome, CursorQuestionRequest } from "@main/types/execution/cursorQuestions.types";
import type { RequestQuestion, RequestResponse } from "@shared/types/conversation/contracts.types";

export const CURSOR_ASK_QUESTION = "cursor/ask_question";

const id = z.string().min(1).max(512);
const text = z.string().refine((value) => value.trim().length > 0);
export const cursorQuestionSchema = z.object({
  sessionId: id.optional(),
  toolCallId: id,
  title: z.string().optional(),
  questions: z.array(z.object({
    id,
    prompt: text,
    options: z.array(z.object({ id, label: text })).min(1)
      .refine((options) => new Set(options.map(({ id }) => id)).size === options.length),
    allowMultiple: z.boolean().optional()
  })).min(1).refine((questions) => new Set(questions.map(({ id }) => id)).size === questions.length)
});

/** The card represents choices as strings, so disambiguate repeated labels before exposing them. */
function cursorQuestionOptions(question: CursorQuestionRequest["questions"][number]): Map<string, string> {
  const labels = question.options.map(({ label }) => label);
  const unique = new Set(labels).size === labels.length;
  return new Map(question.options.map(({ id, label }, index) => [unique ? label : `${index + 1}. ${label}`, id]));
}

export function cursorQuestions(request: CursorQuestionRequest): RequestQuestion[] {
  return request.questions.map((question) => ({
    id: question.id, text: question.prompt, options: [...cursorQuestionOptions(question).keys()],
    multiple: question.allowMultiple ?? false, allowOther: false
  }));
}

export function cursorQuestionAnswer(request: CursorQuestionRequest, response: RequestResponse): CursorQuestionOutcome {
  if (response.kind !== "question") throw new Error("Unsupported question response");
  const answers = request.questions.map((question) => {
    const options = cursorQuestionOptions(question);
    const selectedOptionIds = response.answers[question.id].map((value) => {
      const id = options.get(value);
      if (!id) throw new Error("Unsupported question choice");
      return id;
    });
    return { questionId: question.id, selectedOptionIds };
  });
  return { outcome: "answered", answers };
}
