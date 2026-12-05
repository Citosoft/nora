import assert from "node:assert/strict";
import test from "node:test";
import { describeAttributionUnavailable } from "@/components/app/logic/turnAttribution";
import { checkpointUnavailableSchema } from "@shared/conversations/checkpoints";

test("every checkpoint unavailable reason has a distinct explanation", () => {
  const reasons = [...checkpointUnavailableSchema.options, undefined];
  const labels = reasons.map(describeAttributionUnavailable);
  assert.equal(new Set(labels).size, reasons.length);
  assert.match(describeAttributionUnavailable("limit-exceeded"), /5,000/);
});
