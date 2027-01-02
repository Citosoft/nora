import { isQuestionRequired, questionOffersOther } from "@shared/conversations/questionAnswers";
import type { QuestionAnswers, QuestionRequest, RequestQuestion } from "@shared/types/conversation/contracts.types";
import type { QuestionDraft, QuestionDraftEntry } from "@/types/questionDraft.types";

const emptyEntry: QuestionDraftEntry = { selected: [], other: "", otherOpen: false };

export function emptyDraft(request: Pick<QuestionRequest, "questions">): QuestionDraft {
  return Object.fromEntries(request.questions.map((question) => [question.id, emptyEntry]));
}

export function draftEntry(draft: QuestionDraft, questionId: string): QuestionDraftEntry {
  return draft[questionId] ?? emptyEntry;
}

/** Picking a single choice replaces the previous one, including a typed answer. */
export function toggleOption(draft: QuestionDraft, questionId: string, option: string, multiple: boolean): QuestionDraft {
  const current = draftEntry(draft, questionId);
  if (!multiple) return { ...draft, [questionId]: { ...current, selected: [option], otherOpen: false } };
  const selected = current.selected.includes(option) ? current.selected.filter((value) => value !== option) : [...current.selected, option];
  return { ...draft, [questionId]: { ...current, selected } };
}

/** "Something else" behaves like one more option: for a single choice it takes the place of the picked one. */
export function toggleOther(draft: QuestionDraft, questionId: string, multiple: boolean): QuestionDraft {
  const current = draftEntry(draft, questionId);
  return { ...draft, [questionId]: { ...current, otherOpen: multiple ? !current.otherOpen : true, selected: multiple ? current.selected : [] } };
}

export function typeOther(draft: QuestionDraft, questionId: string, other: string): QuestionDraft {
  return { ...draft, [questionId]: { ...draftEntry(draft, questionId), other } };
}

/** A question's answers as they would be sent; free text counts only while its field is showing. */
export function answersTo(question: RequestQuestion, draft: QuestionDraft): string[] {
  const entry = draftEntry(draft, question.id);
  const other = entry.other.trim();
  if (!question.options.length) return other ? [other] : [];
  const typed = questionOffersOther(question) && entry.otherOpen && other ? [other] : [];
  return question.multiple ? [...new Set([...entry.selected, ...typed])] : [...entry.selected, ...typed].slice(0, 1);
}

/** Whether the user can move past a question: it has an answer, or doesn't need one and isn't half-finished. */
export function canLeaveQuestion(question: RequestQuestion, draft: QuestionDraft): boolean {
  if (answersTo(question, draft).length) return true;
  return !isQuestionRequired(question) && !(question.options.length > 0 && draftEntry(draft, question.id).otherOpen);
}

/** The answers payload, or null while a required question is unanswered. */
export function buildAnswers(request: Pick<QuestionRequest, "questions">, draft: QuestionDraft): QuestionAnswers | null {
  const answers: QuestionAnswers = {};
  for (const question of request.questions) {
    const values = answersTo(question, draft);
    if (values.length) answers[question.id] = values;
    else if (isQuestionRequired(question)) return null;
  }
  return answers;
}
