import type { RequestResponse, QuestionRequest, RequestQuestion } from "@shared/types/conversation/contracts.types";

export type { QuestionRequest, RequestQuestion, QuestionAnswers } from "@shared/types/conversation/contracts.types";

export interface NativeQuestionsProps {
  /** Only what the form reads, so a connector's confirmation can use it as well as a runtime's request. */
  request: Pick<QuestionRequest, "questions" | "status" | "expiresAt">;
  disabled: boolean;
  /** The submit button's label; defaults to "Send answers". */
  submitLabel?: string;
  onRespond(response: RequestResponse): Promise<void>;
}

export interface NativeQuestionFieldProps {
  question: RequestQuestion;
  answers: readonly string[];
  disabled: boolean;
  onChange(answers: string[]): void;
}
