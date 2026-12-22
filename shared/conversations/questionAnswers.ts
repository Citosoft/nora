import type { QuestionAnswers, RequestQuestion } from "@shared/types/conversation/contracts.types";

/** Choice questions offer Other unless the provider requires predefined options. */
export function questionOffersOther(question: RequestQuestion): boolean {
  return question.options.length > 0 && question.allowOther !== false;
}

/** Whether a question must be answered before the request can be submitted. */
export function isQuestionRequired(question: RequestQuestion): boolean {
  return question.required !== false;
}

/** Strips blank entries so optional fields or an empty Other input alongside selected choices do not block submission. */
export function normalizeQuestionAnswers(questions: readonly RequestQuestion[], answers: QuestionAnswers): QuestionAnswers {
  const normalized: QuestionAnswers = {};
  for (const question of questions) {
    if (!Object.hasOwn(answers, question.id)) continue;
    const nonEmpty = (answers[question.id] ?? []).filter((value) => value.trim().length > 0);
    if (nonEmpty.length > 0) normalized[question.id] = nonEmpty;
  }
  return normalized;
}

/** The widget and command boundary must agree on which answers can be submitted. */
export function areQuestionAnswersComplete(questions: readonly RequestQuestion[], answers: QuestionAnswers): boolean {
  return questions.every((question) => {
    const values = Object.hasOwn(answers, question.id) ? answers[question.id] ?? [] : [];
    if (values.length === 0) return !isQuestionRequired(question);
    const predefinedOnly = question.options.length > 0 && !questionOffersOther(question);
    return (question.multiple || values.length === 1)
      && values.every((value) => !!value.trim())
      && (!predefinedOnly || (new Set(values).size === values.length && values.every((value) => question.options.includes(value))));
  });
}
