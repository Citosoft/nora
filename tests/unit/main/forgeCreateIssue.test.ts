import assert from "node:assert/strict";
import { test } from "node:test";
import { normalizeIssueLabels, validateIssueInput } from "@main/orchestrator/forge-remote/common";

test("normalizeIssueLabels trims, removes blanks, and deduplicates labels in order", () => {
  assert.deepEqual(normalizeIssueLabels(undefined), []);
  assert.deepEqual(normalizeIssueLabels([" bug ", "", "ui", "bug", "  ", "priority"]), ["bug", "ui", "priority"]);
});

test("validateIssueInput rejects blank titles and normalizes title, body, and labels", () => {
  assert.throws(() => validateIssueInput({ title: "   ", body: "details" }), /Enter an issue title/);
  assert.deepEqual(
    validateIssueInput({ title: "  Fix crash  ", body: "  Repro steps  ", labels: [" bug ", "bug", "urgent"] }),
    { title: "Fix crash", body: "Repro steps", labels: ["bug", "urgent"] }
  );
});
