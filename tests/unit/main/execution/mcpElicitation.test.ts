import assert from "node:assert/strict";
import test from "node:test";
import { mapMcpElicitation } from "@main/execution/mcpElicitation";
import { handleClaudeElicitation } from "@main/providers/claude/elicitation";
import { claudePlanModeInstructions, GENERAL_TASK_PLAN_MODE_INSTRUCTIONS } from "@main/providers/claude/planMode";
import type { ClaudePrompt } from "@main/types/execution/claude.types";
import { areQuestionAnswersComplete, normalizeQuestionAnswers } from "@shared/conversations/questionAnswers";

test("mapMcpElicitation maps form schemas with enum, oneOf, multi-select, boolean and numeric fields", () => {
  const mapped = mapMcpElicitation({
    mode: "form",
    message: "Configure release",
    requestedSchema: {
      type: "object",
      properties: {
        dryRun: { type: "boolean", title: "Dry run?" },
        channel: { type: "string", title: "Channel", oneOf: [{ const: "beta", title: "Beta" }, { const: "stable", title: "Stable" }] },
        targets: { type: "array", title: "Targets", items: { type: "string", anyOf: [{ const: "mac", title: "macOS" }, { const: "win", title: "Windows" }] } },
        count: { type: "integer", title: "Retries", default: 2 }
      }
    }
  }, "elicit-form", "ReleaseMCP");
  assert.ok(mapped);
  assert.equal(mapped.details.kind, "question");
  if (mapped.details.kind !== "question") return;
  assert.equal(mapped.details.title, "Configure release");
  assert.deepEqual(mapped.details.questions, [
    { id: "dryRun", text: "Dry run?", options: ["Yes", "No"], multiple: false, allowOther: false, required: false },
    { id: "channel", text: "Channel", options: ["Beta", "Stable"], multiple: false, allowOther: false, required: false },
    { id: "targets", text: "Targets", options: ["macOS", "Windows"], multiple: true, allowOther: false, required: false },
    { id: "count", text: "Retries", options: ["2"], multiple: false, allowOther: true, required: false }
  ]);
  assert.deepEqual(mapped.toResponse({
    kind: "question",
    answers: { dryRun: ["Yes"], channel: ["Stable"], targets: ["macOS", "Windows"], count: ["4.9"] }
  }), {
    action: "accept",
    content: { dryRun: true, channel: "stable", targets: ["mac", "win"], count: 4 }
  });
});

test("mapMcpElicitation marks fields omitted from schema.required as optional", () => {
  const mapped = mapMcpElicitation({
    mode: "form",
    message: "Choose an approach",
    requestedSchema: {
      type: "object",
      properties: {
        choice: { type: "string", title: "Choice", enum: ["Option A", "Option B"] },
        other: { type: "string", title: "Other" }
      },
      required: ["choice"]
    }
  }, "elicit-optional", "Agent");
  assert.ok(mapped);
  assert.equal(mapped.details.kind, "question");
  if (mapped.details.kind !== "question") return;
  assert.deepEqual(mapped.details.questions, [
    { id: "choice", text: "Choice", options: ["Option A", "Option B"], multiple: false, allowOther: false },
    { id: "other", text: "Other", options: [], multiple: false, allowOther: true, required: false }
  ]);
  assert.deepEqual(mapped.toResponse({
    kind: "question",
    answers: { choice: ["Option A"] }
  }), {
    action: "accept",
    content: { choice: "Option A" }
  });
});

test("mapMcpElicitation treats all fields as optional when schema.required is omitted", () => {
  const mapped = mapMcpElicitation({
    mode: "form",
    message: "The agent has a question.",
    requestedSchema: {
      type: "object",
      properties: {
        q0: { type: "string", title: "How would you like to proceed?", enum: ["Extend existing", "Add third option"] },
        q0_other: { type: "string", title: "Other", description: "Optional free-form answer" }
      }
    }
  }, "elicit-no-required", "Agent");
  assert.ok(mapped);
  assert.equal(mapped.details.kind, "question");
  if (mapped.details.kind !== "question") return;
  assert.deepEqual(mapped.details.questions, [
    { id: "q0", text: "How would you like to proceed?", options: ["Extend existing", "Add third option"], multiple: false, allowOther: false, required: false },
    { id: "q0_other", text: "Other — Optional free-form answer", options: [], multiple: false, allowOther: true, required: false }
  ]);
  const selectedOnly = normalizeQuestionAnswers(mapped.details.questions, { q0: ["Extend existing"], q0_other: [""] });
  assert.equal(areQuestionAnswersComplete(mapped.details.questions, selectedOnly), true);
  assert.deepEqual(mapped.toResponse({ kind: "question", answers: selectedOnly }), {
    action: "accept",
    content: { q0: "Extend existing" }
  });
  const otherOnly = normalizeQuestionAnswers(mapped.details.questions, { q0_other: ["Custom approach"] });
  assert.equal(areQuestionAnswersComplete(mapped.details.questions, otherOnly), true);
  assert.deepEqual(mapped.toResponse({ kind: "question", answers: otherOnly }), {
    action: "accept",
    content: { q0_other: "Custom approach" }
  });
});

test("mapMcpElicitation maps URL mode only for safe http/https URLs", () => {
  const mapped = mapMcpElicitation({
    mode: "url",
    title: "Sign in to Linear",
    message: "Complete OAuth in your browser to continue.",
    url: "https://linear.app/oauth/authorize?client_id=123"
  }, "elicit-url", "Linear");
  assert.ok(mapped);
  assert.equal(mapped.details.kind, "approval");
  if (mapped.details.kind !== "approval") return;
  assert.equal(mapped.details.title, "Sign in to Linear");
  assert.equal(mapped.details.details?.reason, "Complete OAuth in your browser to continue.");
  assert.equal(mapped.details.details?.url, "https://linear.app/oauth/authorize?client_id=123");
  assert.deepEqual(mapped.toResponse({ kind: "approval", optionId: "accept" }), { action: "accept" });
  assert.deepEqual(mapped.toResponse({ kind: "approval", optionId: "decline" }), { action: "decline" });
  assert.deepEqual(mapped.toResponse({ kind: "approval", optionId: "cancel" }), { action: "cancel" });

  assert.equal(mapMcpElicitation({ mode: "url", message: "Open file", url: "file:///etc/passwd" }, "bad-1", "Server"), null);
  assert.equal(mapMcpElicitation({ mode: "url", message: "Run script", url: "javascript:void(0)" }, "bad-2", "Server"), null);
  assert.equal(mapMcpElicitation({ mode: "url", message: "Empty", url: "   " }, "bad-3", "Server"), null);
});

test("handleClaudeElicitation routes form and URL requests through onRequest and returns MCP results", async () => {
  const prompts: ClaudePrompt[] = [];
  const controller = new AbortController();

  const formResult = await handleClaudeElicitation({
    serverName: "github",
    message: "Choose repository",
    mode: "form",
    requestedSchema: { type: "object", properties: { repo: { type: "string", title: "Repository" } } }
  }, controller.signal, async (prompt) => {
    prompts.push(prompt);
    return { kind: "question", answers: { repo: ["citosoft/nora"] } };
  }, () => "id-1");
  assert.deepEqual(formResult, { action: "accept", content: { repo: "citosoft/nora" } });
  assert.equal(prompts[0].kind, "question");
  assert.equal(prompts[0].nativeId, "elicitation:github:id-1");

  const urlResult = await handleClaudeElicitation({
    serverName: "slack",
    message: "Sign in to Slack",
    mode: "url",
    url: "https://slack.com/oauth/v2/authorize",
    elicitationId: "e-42"
  }, controller.signal, async (prompt) => {
    prompts.push(prompt);
    return { kind: "approval", optionId: "accept" };
  });
  assert.deepEqual(urlResult, { action: "accept" });
  assert.equal(prompts[1].kind, "approval");
  assert.equal(prompts[1].nativeId, "elicitation:e-42");

  controller.abort();
  const abortedResult = await handleClaudeElicitation({
    serverName: "slack",
    message: "Sign in",
    mode: "url",
    url: "https://slack.com/oauth/v2/authorize"
  }, controller.signal, async () => {
    throw new Error("should not be called");
  });
  assert.deepEqual(abortedResult, { action: "cancel" });
});

test("claudePlanModeInstructions targets non-coding threads without altering git repo or app builder threads", () => {
  const gitWorkspace = { projectId: "p1", environmentId: "e1", checkoutId: "c1", path: "/repo", branch: "main", versionControl: "git" as const, access: "write" as const };
  const folderWorkspace = { ...gitWorkspace, branch: "", versionControl: "none" as const };

  assert.equal(claudePlanModeInstructions({ workspace: gitWorkspace }), undefined);
  assert.equal(claudePlanModeInstructions({ workspace: folderWorkspace, source: { kind: "app", appId: null } }), undefined);
  assert.equal(claudePlanModeInstructions({ workspace: folderWorkspace }), GENERAL_TASK_PLAN_MODE_INSTRUCTIONS);
  assert.equal(claudePlanModeInstructions({
    workspace: gitWorkspace,
    direct: { botId: "b1", name: "Researcher", role: "Assistant", avatar: { seed: 1 }, scope: { kind: "global" }, workspaceId: "p1", retiredAt: null }
  }), GENERAL_TASK_PLAN_MODE_INSTRUCTIONS);
  assert.equal(claudePlanModeInstructions({ workspace: gitWorkspace, chatBranch: { from: null } }), GENERAL_TASK_PLAN_MODE_INSTRUCTIONS);
});
