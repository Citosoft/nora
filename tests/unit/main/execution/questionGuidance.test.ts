import assert from "node:assert/strict";
import test from "node:test";
import { questionGuidance, questionToolOf } from "@main/execution/questionGuidance";
import { ACP_PROVIDER_KINDS } from "@shared/providers/providerKinds";

test("chat tools provide ask_user to ACP agents and preserve native Codex and Claude tools", () => {
  assert.equal(questionToolOf("claude"), "AskUserQuestion");
  assert.equal(questionToolOf("codex"), "request_user_input");
  assert.equal(questionToolOf("claude", true), "AskUserQuestion");
  assert.equal(questionToolOf("codex", true), "request_user_input");
  for (const kind of ACP_PROVIDER_KINDS) {
    assert.equal(questionToolOf(kind), "acp-elicitation", kind);
    assert.equal(questionToolOf(kind, true), "ask_user", kind);
  }
  assert.equal(questionToolOf("nora"), null);
  assert.equal(questionToolOf("unknown-runtime"), null);
});

test("questionGuidance names fixed tools, keeps ACP wording tool-agnostic, and appends after role guidance", () => {
  const native = questionGuidance("AskUserQuestion", "Be brief.");
  assert.ok(native.startsWith("Be brief.\n\n"));
  assert.match(native, /use AskUserQuestion rather than writing a question/);
  const acp = questionGuidance("acp-elicitation");
  assert.match(acp, /ACP form elicitation/);
  assert.match(acp, /use your interactive question or elicitation tool/);
  assert.doesNotMatch(acp, /acp-elicitation/, "the internal identifier never reaches the agent");
});
