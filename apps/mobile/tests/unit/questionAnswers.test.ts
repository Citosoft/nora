import { describe, expect, it } from "vitest";
import type { QuestionRequest } from "@shared/types/conversation/contracts.types";
import { answersTo, buildAnswers, canLeaveQuestion, emptyDraft, toggleOption, toggleOther, typeOther } from "@/state/questionAnswers";
import { at } from "../../../../tests/unit/shared/remote-access/client/fixtures/conversationFixtures";

const request: QuestionRequest = { id: "req", runId: "run", attemptId: "a", nativeId: "n", status: "pending", createdAt: at, expiresAt: at, title: "Choices",
  kind: "question", questions: [
    { id: "format", text: "Format?", options: ["PDF", "Slides"], multiple: false },
    { id: "sections", text: "Sections?", options: ["Summary", "Budget"], multiple: true }
  ] };

describe("question answers", () => {
  it("requires every question to be answered", () => {
    expect(buildAnswers(request, emptyDraft(request))).toBeNull();
  });

  it("builds single, multiple and other answers keyed by question ID", () => {
    let draft = toggleOption(emptyDraft(request), "format", "PDF", false);
    draft = toggleOption(draft, "format", "Slides", false);
    draft = toggleOption(draft, "sections", "Summary", true);
    draft = toggleOption(draft, "sections", "Budget", true);
    expect(buildAnswers(request, draft)).toEqual({ format: ["Slides"], sections: ["Summary", "Budget"] });
    const withOther = { ...draft, format: { selected: [], other: "  Word doc ", otherOpen: true } };
    expect(buildAnswers(request, withOther)).toEqual({ format: ["Word doc"], sections: ["Summary", "Budget"] });
    const withMultipleOther = { ...draft, sections: { selected: ["Summary"], other: "Appendix", otherOpen: true } };
    expect(buildAnswers(request, withMultipleOther)).toEqual({ format: ["Slides"], sections: ["Summary", "Appendix"] });
  });

  it("treats a typed answer as one more choice", () => {
    const [format] = request.questions;
    if (!format) throw new Error("missing question");
    let draft = toggleOther(toggleOption(emptyDraft(request), "format", "PDF", false), "format", false);
    expect(answersTo(format, draft)).toEqual([]);
    expect(canLeaveQuestion(format, draft)).toBe(false);
    draft = typeOther(draft, "format", "Word");
    expect(answersTo(format, draft)).toEqual(["Word"]);
    expect(answersTo(format, toggleOption(draft, "format", "Slides", false))).toEqual(["Slides"]);
  });

  it("lets an optional question be skipped, but not left half-answered", () => {
    const optional = { id: "notes", text: "Anything else?", options: ["No"], multiple: false, required: false };
    const draft = emptyDraft({ ...request, questions: [optional] });
    expect(canLeaveQuestion(optional, draft)).toBe(true);
    expect(canLeaveQuestion(optional, toggleOther(draft, "notes", false))).toBe(false);
  });
});
