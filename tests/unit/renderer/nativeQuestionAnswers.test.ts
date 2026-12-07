import assert from "node:assert/strict";
import test from "node:test";
import { selectQuestionOption, setOtherQuestionAnswer } from "@/components/app/logic/nativeQuestionAnswers";
import { areQuestionAnswersComplete, isQuestionRequired, normalizeQuestionAnswers, questionOffersOther } from "@shared/conversations/questionAnswers";
import type { RequestQuestion } from "@/components/app/types/nativeQuestions.types";
import { validateResponse } from "@main/execution/decideCommand";

const single: RequestQuestion = { id: "approach", text: "Which approach?", options: ["A", "B", "C"], multiple: false };
const multiple: RequestQuestion = { ...single, id: "targets", text: "Which targets?", multiple: true };
const freeText: RequestQuestion = { id: "details", text: "Anything else?", options: [], multiple: false };

test("single selection replaces the previous answer without mutating it", () => {
  const previous = ["A"];
  assert.deepEqual(selectQuestionOption(single, previous, "B", true), ["B"]);
  assert.deepEqual(previous, ["A"]);
});

test("multiple selections toggle independently, remain unique and follow option order", () => {
  let answers = selectQuestionOption(multiple, [], "C", true);
  answers = selectQuestionOption(multiple, answers, "A", true);
  answers = selectQuestionOption(multiple, answers, "A", true);
  assert.deepEqual(answers, ["A", "C"]);
  assert.deepEqual(selectQuestionOption(multiple, answers, "A", false), ["C"]);
  assert.deepEqual(selectQuestionOption(multiple, answers, "invalid", true), answers);
});

test("submission requires a valid answer for every question", () => {
  const questions = [single, multiple, freeText];
  const answers = { approach: ["B"], targets: ["A", "C"], details: ["Keep it simple"] };
  assert.equal(areQuestionAnswersComplete(questions, answers), true);
  assert.equal(areQuestionAnswersComplete(questions, { ...answers, targets: [] }), false);
  assert.equal(areQuestionAnswersComplete(questions, { ...answers, details: ["  "] }), false);
  assert.equal(areQuestionAnswersComplete(questions, { ...answers, approach: ["A", "B"] }), false);
  assert.equal(areQuestionAnswersComplete(questions, { ...answers, approach: ["Custom"] }), true);
  assert.equal(areQuestionAnswersComplete(questions, {}), false);
});

test("Other answers require text and coexist with multiple selections", () => {
  const pending = setOtherQuestionAnswer(multiple, ["B"], "");
  assert.deepEqual(pending, ["B", ""]);
  assert.equal(areQuestionAnswersComplete([multiple], { targets: pending }), false);
  const answers = setOtherQuestionAnswer(multiple, pending, "Custom answer");
  assert.deepEqual(selectQuestionOption(multiple, answers, "C", true), ["B", "C", "Custom answer"]);
  assert.equal(areQuestionAnswersComplete([multiple], { targets: answers }), true);
  assert.deepEqual(setOtherQuestionAnswer(single, ["B"], "Custom"), ["Custom"]);
});

test("predefined-only questions hide Other and reject custom or repeated answers", () => {
  const question = { ...multiple, allowOther: false };
  assert.equal(questionOffersOther(question), false);
  assert.equal(areQuestionAnswersComplete([question], { targets: ["A", "C"] }), true);
  assert.equal(areQuestionAnswersComplete([question], { targets: ["A", "Custom"] }), false);
  assert.equal(areQuestionAnswersComplete([question], { targets: ["A", "A"] }), false);
});

test("selected answers match the execution response contract for mixed question types", () => {
  const questions = [single, multiple, freeText];
  const answers = {
    approach: selectQuestionOption(single, ["A"], "B", true),
    targets: selectQuestionOption(multiple, ["A"], "C", true),
    details: ["Include documentation"]
  };
  assert.equal(areQuestionAnswersComplete(questions, answers), true);
  assert.doesNotThrow(() => validateResponse({
    kind: "question", id: "request", nativeId: "native", runId: "run", attemptId: "attempt", title: "Choose",
    status: "pending", createdAt: "2026-11-10T10:00:00.000Z", expiresAt: "2026-11-10T11:00:00.000Z", questions
  }, { kind: "question", answers }));
});

test("normalizeQuestionAnswers lets multi-select commit when Other is checked but empty alongside another choice", () => {
  const pending = setOtherQuestionAnswer(multiple, ["B"], "");
  const normalized = normalizeQuestionAnswers([multiple], { targets: pending });
  assert.deepEqual(normalized, { targets: ["B"] });
  assert.equal(areQuestionAnswersComplete([multiple], normalized), true);

  const onlyBlankOther = normalizeQuestionAnswers([multiple], { targets: ["   "] });
  assert.deepEqual(onlyBlankOther, {});
  assert.equal(areQuestionAnswersComplete([multiple], onlyBlankOther), false);
});

test("optional questions can be left unanswered and still pass execution validation", () => {
  const optionalOther: RequestQuestion = { id: "other", text: "Other", options: [], multiple: false, allowOther: true, required: false };
  const questions = [single, optionalOther];
  assert.equal(isQuestionRequired(single), true);
  assert.equal(isQuestionRequired(optionalOther), false);

  const normalized = normalizeQuestionAnswers(questions, { approach: ["A"], other: ["  "] });
  assert.deepEqual(normalized, { approach: ["A"] });
  assert.equal(areQuestionAnswersComplete(questions, normalized), true);
  assert.doesNotThrow(() => validateResponse({
    kind: "question", id: "request", nativeId: "native", runId: "run", attemptId: "attempt", title: "Choose",
    status: "pending", createdAt: "2026-11-10T10:00:00.000Z", expiresAt: "2026-11-10T11:00:00.000Z", questions
  }, { kind: "question", answers: normalized }));

  assert.throws(() => validateResponse({
    kind: "question", id: "request", nativeId: "native", runId: "run", attemptId: "attempt", title: "Choose",
    status: "pending", createdAt: "2026-11-10T10:00:00.000Z", expiresAt: "2026-11-10T11:00:00.000Z", questions
  }, { kind: "question", answers: { approach: ["A"], unknown: ["X"] } }));
});
