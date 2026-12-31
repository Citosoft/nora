import assert from "node:assert/strict";
import test from "node:test";
import { mapAcpElicitation } from "@main/providers/acp/elicitation";

test("mapAcpElicitation turns an empty confirmation form into a Confirm/Decline/Cancel approval request", () => {
  const mapped = mapAcpElicitation({
    mode: "form",
    sessionId: "s1",
    message: "Send draft message to @rpage?",
    requestedSchema: { type: "object", properties: {} }
  }, "elicit-1", "OpenCode");
  assert.ok(mapped);
  assert.equal(mapped.details.kind, "approval");
  assert.equal(mapped.details.title, "Send draft message to @rpage?");
  if (mapped.details.kind !== "approval") return;
  assert.deepEqual(mapped.details.options.map((o) => [o.id, o.label, o.intent]), [
    ["accept", "Confirm", "allow"],
    ["decline", "Decline", "deny"],
    ["cancel", "Cancel", "cancel"]
  ]);
  assert.deepEqual(mapped.toResponse({ kind: "approval", optionId: "accept" }), { action: "accept", content: {} });
  assert.deepEqual(mapped.toResponse({ kind: "approval", optionId: "decline" }), { action: "decline" });
  assert.deepEqual(mapped.toResponse({ kind: "approval", optionId: "cancel" }), { action: "cancel" });
});

test("mapAcpElicitation maps boolean, enum, titled oneOf, multi-select, and number fields into structured questions", () => {
  const mapped = mapAcpElicitation({
    mode: "form",
    sessionId: "s1",
    message: "Configure deployment",
    requestedSchema: {
      type: "object",
      properties: {
        confirm: { type: "boolean", title: "Proceed with deploy?" },
        env: { type: "string", title: "Environment", oneOf: [{ const: "staging", title: "Staging" }, { const: "prod", title: "Production" }] },
        regions: { type: "array", title: "Regions", items: { type: "string", enum: ["us-east", "eu-west"] } },
        retries: { type: "integer", title: "Retries", default: 3 }
      }
    }
  }, "elicit-2", "OpenCode");
  assert.ok(mapped);
  assert.equal(mapped.details.kind, "question");
  if (mapped.details.kind !== "question") return;
  assert.deepEqual(mapped.details.questions, [
    { id: "confirm", text: "Proceed with deploy?", options: ["Yes", "No"], multiple: false, allowOther: false, required: false },
    { id: "env", text: "Environment", options: ["Staging", "Production"], multiple: false, allowOther: false, required: false },
    { id: "regions", text: "Regions", options: ["us-east", "eu-west"], multiple: true, allowOther: false, required: false },
    { id: "retries", text: "Retries", options: ["3"], multiple: false, allowOther: true, required: false }
  ]);
  const response = mapped.toResponse({
    kind: "question",
    answers: { confirm: ["Yes"], env: ["Production"], regions: ["us-east", "eu-west"], retries: ["5"] }
  });
  assert.deepEqual(response, {
    action: "accept",
    content: { confirm: true, env: "prod", regions: ["us-east", "eu-west"], retries: 5 }
  });
});

test("mapAcpElicitation maps url mode into a browser sign-in approval with accept/decline/cancel", () => {
  const mapped = mapAcpElicitation({
    mode: "url",
    sessionId: "s1",
    elicitationId: "u1",
    url: "https://example.com/auth",
    message: "Authenticate with Example"
  }, "elicit-3", "OpenCode");
  assert.ok(mapped);
  assert.equal(mapped.details.kind, "approval");
  assert.equal(mapped.details.title, "Authenticate with Example");
  if (mapped.details.kind !== "approval") return;
  assert.equal(mapped.details.details?.kind, "network");
  assert.equal(mapped.details.details?.url, "https://example.com/auth");
  assert.deepEqual(mapped.details.options.map((o) => [o.id, o.intent]), [
    ["accept", "allow"],
    ["decline", "deny"],
    ["cancel", "cancel"]
  ]);
  assert.deepEqual(mapped.toResponse({ kind: "approval", optionId: "accept" }), { action: "accept" });
  assert.deepEqual(mapped.toResponse({ kind: "approval", optionId: "decline" }), { action: "decline" });
  assert.deepEqual(mapped.toResponse({ kind: "approval", optionId: "cancel" }), { action: "cancel" });
});

test("mapAcpElicitation rejects unsafe URLs and unsupported custom modes", () => {
  const unsafe = mapAcpElicitation({
    mode: "url",
    sessionId: "s1",
    elicitationId: "u2",
    url: "javascript:alert(1)",
    message: "Bad link"
  }, "elicit-4", "OpenCode");
  assert.equal(unsafe, null);

  const custom = mapAcpElicitation({
    mode: "_vendor_custom",
    sessionId: "s1",
    message: "Custom prompt"
  }, "elicit-5", "OpenCode");
  assert.equal(custom, null);
});
