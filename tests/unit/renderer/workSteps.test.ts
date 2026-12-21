import assert from "node:assert/strict";
import test from "node:test";
import type { ToolActivity } from "@shared/types/conversation/contracts.types";
import { workSteps } from "@/components/app/logic/workSteps";

const step: ToolActivity = { id: "1", runId: "turn", kind: "tool", label: "mcp__gmail__get_message",
  state: "completed", output: "private", createdAt: "2026-12-11T10:00:00.000Z", details: { category: "integration" } };

test("Work groups completed actions without counting failed or unfinished calls as successes", () => {
  assert.equal(workSteps([step, step, { ...step, state: "failed" }, { ...step, label: "create_draft" },
    { ...step, state: "running" }]), "Read a message (2 times) · Created a draft · Working…");
  assert.equal(workSteps([{ ...step, state: "declined" }]), "Work steps");
});

test("Work summaries keep commands, inputs, outputs and unfamiliar tool names private", () => {
  assert.equal(workSteps([{ ...step, label: "bash", details: { category: "command", input: "private" } },
    { ...step, label: "mcp__private__special_action" }]), "Completed a step · Used a connected service");
});
