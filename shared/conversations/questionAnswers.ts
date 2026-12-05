import type { QuestionAnswers, RequestQuestion } from "@shared/types/conversation/contracts.types";

/** Choice questions offer Other unless the provider requires predefined options. */
export function questionOffersOther(question: RequestQuestion): boolean {
  return question.options.length > 0 && question.allowOther !== false;
}

/** The widget and command boundary must agree on which answers can be submitted. */
export function areQuestionAnswersComplete(questions: readonly RequestQuestion[], answers: QuestionAnswers): boolean {
  return questions.every((question) => {
    const values = Object.hasOwn(answers, question.id) ? answers[question.id] : [];
    const predefinedOnly = question.options.length > 0 && !questionOffersOther(question);
    return values.length > 0 && (question.multiple || values.length === 1)
      && values.every((value) => !!value.trim())
      && (!predefinedOnly || (new Set(values).size === values.length && values.every((value) => question.options.includes(value))));
  });
}
