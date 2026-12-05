import assert from "node:assert/strict";
import test from "node:test";
import { RequestError } from "@agentclientprotocol/sdk";
import { acpFailure } from "@main/providers/acp/errors";

test("acpFailure surfaces Cursor additional model usage limit errors with usage-limit code", () => {
  const error = new RequestError(-32603, "Internal error", {
    details: "You have reached your additional model usage limit on Cursor. Enable on-demand usage or switch models.",
    resetsAt: "2026-12-10T00:00:00.000Z"
  });
  const failure = acpFailure(error, "Cursor Agent");
  assert.equal(failure.code, "usage-limit");
  assert.equal(failure.resetsAt, "2026-12-10T00:00:00.000Z");
  assert.match(failure.message, /additional model usage limit/i);
  assert.equal(failure.message.endsWith("."), false);
});

test("acpFailure falls back to recent stderr when JSON-RPC error message is generic", () => {
  const error = new RequestError(-32603, "Internal error");
  const failure = acpFailure(error, "Cursor Agent", "INFO booting\nError: Monthly API model usage limit reached. Upgrade your plan.");
  assert.equal(failure.code, "usage-limit");
  assert.match(failure.message, /Monthly API model usage limit reached/i);
});

test("acpFailure surfaces specific non-usage provider error details", () => {
  const error = new RequestError(-32602, "Model claude-4-opus is not enabled for your organization");
  const failure = acpFailure(error, "Cursor Agent");
  assert.equal(failure.code, "provider");
  assert.equal(failure.message, "Cursor Agent: Model claude-4-opus is not enabled for your organization");
});

test("acpFailure maps auth required errors to authentication", () => {
  const error = new RequestError(-32000, "Authentication required");
  const failure = acpFailure(error, "Cursor Agent");
  assert.equal(failure.code, "authentication");
  assert.equal(failure.message, "Sign in to Cursor Agent before sending");
});

test("acpFailure falls back to generic provider message when no diagnostic detail exists", () => {
  const error = new RequestError(-32603, "Internal error");
  const failure = acpFailure(error, "Cursor Agent");
  assert.equal(failure.code, "provider");
  assert.equal(failure.message, "Cursor Agent could not run this request; check its configuration and sign-in, then retry");
});
