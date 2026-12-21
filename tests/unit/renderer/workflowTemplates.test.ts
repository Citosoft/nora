import { normalizeLoopDefinition } from "@main/loops/loopValidation";
import { workflowDraftFromTemplate, workflowPayloadFromDraft } from "@/components/app/logic/workflowDraft";
import { groupWorkflowTemplates, WORKFLOW_TEMPLATES } from "@shared/workflows/templates/catalog";
import { presetRoleSchema } from "@shared/personalization/contracts";
import assert from "node:assert/strict";
import test from "node:test";
import { MAX_GOAL_HINT_LENGTH } from "@main/loops/loopValidation";

const now = new Date("2026-06-09T10:00:00.000Z");

test("every built-in template saves as a valid workflow", () => {
  for (const template of WORKFLOW_TEMPLATES) {
    const draft = workflowDraftFromTemplate(template, `loop-${template.id}`, "claude", now);
    const saved = normalizeLoopDefinition({ projectId: "project", definition: workflowPayloadFromDraft(draft, now) }, now.toISOString());
    assert.equal(saved.stages.length, template.steps.length, template.id);
    assert.equal(saved.trigger.kind, "manual", template.id);
    assert.ok(saved.stages.some((stage) => stage.kind === "writer"), template.id);
  }
});

test("template ids are unique and approval steps ask the person who started the run", () => {
  assert.equal(new Set(WORKFLOW_TEMPLATES.map((template) => template.id)).size, WORKFLOW_TEMPLATES.length);
  const draft = workflowDraftFromTemplate(WORKFLOW_TEMPLATES.find((template) => template.id === "implement-and-review")!, "loop-x", "claude", now);
  const approval = draft.stages.find((stage) => stage.kind === "approval");
  assert.deepEqual(approval?.approval?.approver, { kind: "me" });
});

test("every role is recommended at least two templates, and groups never overlap", () => {
  for (const id of presetRoleSchema.options) {
    const { recommended, others } = groupWorkflowTemplates({ id });
    assert.ok(recommended.length >= 2, id);
    assert.equal(recommended.length + others.length, WORKFLOW_TEMPLATES.length);
    assert.ok(others.every((template) => !recommended.includes(template)));
  }
  assert.deepEqual(groupWorkflowTemplates({ id: "custom", description: "Teacher" }), groupWorkflowTemplates({ id: "general" }));
  assert.deepEqual(groupWorkflowTemplates(null), groupWorkflowTemplates({ id: "general" }));
});

test("every template tells the person what to type as the goal, and it survives saving", () => {
  for (const template of WORKFLOW_TEMPLATES) {
    assert.ok(template.goalHint.length > 0 && template.goalHint.length <= MAX_GOAL_HINT_LENGTH, template.id);
    const draft = workflowDraftFromTemplate(template, `loop-${template.id}`, "claude", now);
    const saved = normalizeLoopDefinition({ projectId: "project", definition: workflowPayloadFromDraft(draft, now) }, now.toISOString());
    assert.equal(saved.goalHint, template.goalHint, template.id);
  }
});
