import assert from "node:assert/strict";
import test from "node:test";
import { confirmationResponseProblem } from "@shared/connectors/confirmationResponse";
import type { ConnectorConfirmationRequest } from "@shared/types/connectors/authPrompt.types";

const approval: ConnectorConfirmationRequest = { kind: "approval", title: "Delete?", options: [{ id: "accept", label: "Confirm" }, { id: "decline", label: "Decline" }] };
const question: ConnectorConfirmationRequest = { kind: "question", title: "Delete?", questions: [
  { id: "approval_choice", text: "Delete this event?", options: ["Delete", "Keep"], multiple: false, allowOther: false },
  { id: "note", text: "Note", options: [], multiple: false, allowOther: true, required: false }
] };

test("only answers that fit what the server asked are passed on", () => {
  assert.equal(confirmationResponseProblem(approval, { kind: "approval", optionId: "accept" }), null);
  assert.ok(confirmationResponseProblem(approval, { kind: "approval", optionId: "acceptForSession" }));
  assert.ok(confirmationResponseProblem(approval, { kind: "question", answers: {} }));
  assert.equal(confirmationResponseProblem(question, { kind: "question", answers: { approval_choice: ["Delete"] } }), null);
  assert.equal(confirmationResponseProblem(question, { kind: "question", answers: { approval_choice: ["Keep"], note: ["later"] } }), null);
  assert.ok(confirmationResponseProblem(question, { kind: "question", answers: { approval_choice: ["Maybe"] } }));
  assert.ok(confirmationResponseProblem(question, { kind: "question", answers: { note: ["missing the required choice"] } }));
  assert.ok(confirmationResponseProblem(question, { kind: "question", answers: { approval_choice: ["Delete"], injected: ["x"] } }));
  assert.ok(confirmationResponseProblem(question, { kind: "approval", optionId: "accept" }));
});
