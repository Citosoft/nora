import assert from "node:assert/strict";
import test from "node:test";
import { ACP_AGENT_DEFAULT, ACP_ALLOW_AND_AUTO, acpAutoSwitchTarget, acpControlChanges, acpControlPlan } from "@main/providers/acp/sessionControls";
import { acpApprovalOptions, acpDiffPatch, acpTurnOutcome, applyAcpToolUpdate } from "@main/providers/acp/normalize";
import { timelineItemSchema } from "@shared/conversations/contracts";

const identity = { id: "tool", runId: "run", createdAt: "2026-10-21T10:00:00.000Z" };

test("ACP tool updates merge partially, keep diffs as patches and never reopen a settled tool", () => {
  const started = applyAcpToolUpdate(undefined, { toolCallId: "t", title: "Edit file", kind: "edit", status: "in_progress", locations: [{ path: "src/a.ts" }] }, identity);
  assert.ok(started);
  timelineItemSchema.parse(started);
  assert.equal(started.details?.category, "file");
  assert.equal(started.details?.input, "src/a.ts");
  const done = applyAcpToolUpdate(started, { toolCallId: "t", status: "completed", content: [{ type: "diff", path: "src/a.ts", oldText: "old", newText: "new" }] }, identity);
  assert.ok(done);
  assert.equal(done.state, "completed");
  assert.equal(done.label, "Edit file");
  assert.equal(done.details?.patch, "--- a/src/a.ts\n+++ b/src/a.ts\n@@ -1,1 +1,1 @@\n-old\n+new");
  assert.equal(applyAcpToolUpdate(done, { toolCallId: "t", status: "in_progress" }, identity), null);
});

test("ACP new-file diffs patch from /dev/null", () => {
  assert.equal(acpDiffPatch("n.txt", null, "a\nb"), "--- /dev/null\n+++ b/n.txt\n@@ -0,0 +1,2 @@\n+a\n+b");
});

test("ACP stop reasons map to finished outcomes", () => {
  assert.deepEqual(acpTurnOutcome("end_turn", "Agent"), { status: "completed", failure: null });
  assert.deepEqual(acpTurnOutcome("cancelled", "Agent"), { status: "interrupted", failure: null });
  assert.equal(acpTurnOutcome("max_tokens", "Agent").failure?.code, "provider");
  assert.equal(acpTurnOutcome("refusal", "Agent").failure?.retryable, false);
});

test("ACP controls fall back to agent defaults and reject selections the agent does not offer", () => {
  const plan = acpControlPlan({}, "Agent");
  assert.deepEqual(plan.models.map((model) => model.id), [ACP_AGENT_DEFAULT]);
  assert.deepEqual(plan.policies, [{ id: ACP_AGENT_DEFAULT, label: "Use agent settings", description: "Use the agent's configured permission mode without overriding it." }]);
  assert.deepEqual(acpControlChanges({}, { model: ACP_AGENT_DEFAULT, reasoning: null, permissionPolicy: ACP_AGENT_DEFAULT }), { ok: true, changes: [] });
  const setup = { configOptions: [{ id: "mode", name: "Mode", category: "mode", type: "select" as const, currentValue: "safe",
    options: [{ group: "g", name: "Modes", options: [{ value: "safe", name: "Safe" }, { value: "yolo", name: "Auto" }] }] }] };
  assert.deepEqual(acpControlPlan(setup, "Agent").policies, [{ id: "safe", label: "Safe" }, { id: "yolo", label: "Auto" }]);
  assert.deepEqual(acpControlChanges(setup, { model: ACP_AGENT_DEFAULT, reasoning: null, permissionPolicy: "yolo" }),
    { ok: true, changes: [{ kind: "config", configId: "mode", value: "yolo" }] });
  assert.equal(acpControlChanges(setup, { model: "other", reasoning: null, permissionPolicy: "safe" }).ok, false);
});

test("ACP auto-switch target resolves Auto mode only from confirmation modes", () => {
  const antigravitySetup = {
    modes: {
      currentModeId: "default",
      availableModes: [
        { id: "default", name: "Default" },
        { id: "accept-edits", name: "Accept edits" },
        { id: "auto", name: "Auto" },
        { id: "plan", name: "Plan" }
      ]
    }
  };
  assert.deepEqual(acpAutoSwitchTarget(antigravitySetup, "default"),
    { policyId: "auto", label: "Auto", change: { kind: "mode", modeId: "auto" } });
  assert.deepEqual(acpAutoSwitchTarget(antigravitySetup, "accept-edits"),
    { policyId: "auto", label: "Auto", change: { kind: "mode", modeId: "auto" } });
  assert.deepEqual(acpAutoSwitchTarget(antigravitySetup, ACP_AGENT_DEFAULT),
    { policyId: "auto", label: "Auto", change: { kind: "mode", modeId: "auto" } });
  assert.equal(acpAutoSwitchTarget(antigravitySetup, "auto"), null);
  assert.equal(acpAutoSwitchTarget(antigravitySetup, "plan"), null);
  assert.equal(acpAutoSwitchTarget({ modes: { currentModeId: "auto", availableModes: antigravitySetup.modes.availableModes } }, ACP_AGENT_DEFAULT), null);

  const configOnlySetup = {
    configOptions: [{
      id: "mode", name: "Mode", category: "mode", type: "select" as const, currentValue: "default",
      options: [{ value: "default", name: "Default" }, { value: "auto", name: "Auto" }]
    }]
  };
  assert.deepEqual(acpAutoSwitchTarget(configOnlySetup, "default"),
    { policyId: "auto", label: "Auto", change: { kind: "config", configId: "mode", value: "auto" } });

  const yoloSetup = {
    modes: { currentModeId: "safe", availableModes: [{ id: "safe", name: "Safe" }, { id: "yolo", name: "Auto" }] }
  };
  assert.equal(acpAutoSwitchTarget(yoloSetup, "safe"), null);
});

test("ACP approval options splice Allow and switch to Auto right after allow_once", () => {
  const target = { policyId: "auto", label: "Auto", change: { kind: "mode" as const, modeId: "auto" } };
  const options = acpApprovalOptions(
    [{ optionId: "allow", name: "Allow", kind: "allow_once" }, { optionId: "deny", name: "Deny", kind: "reject_once" }],
    { target, label: "Antigravity" }
  );
  assert.deepEqual(options, [
    { id: "allow", label: "Allow", intent: "allow", scope: "once" },
    {
      id: ACP_ALLOW_AND_AUTO,
      label: "Allow and switch to Auto",
      intent: "allow",
      switchesPolicy: "auto",
      description: "Allow this action and switch Antigravity to Auto for the rest of this thread."
    },
    { id: "deny", label: "Deny", intent: "deny", scope: "once" }
  ]);
  // Without an allow_once choice, the synthetic switch option is omitted.
  const withoutAllowOnce = acpApprovalOptions([{ optionId: "deny", name: "Deny", kind: "reject_once" }], { target, label: "Antigravity" });
  assert.deepEqual(withoutAllowOnce.map((option) => option.id), ["deny"]);
});
