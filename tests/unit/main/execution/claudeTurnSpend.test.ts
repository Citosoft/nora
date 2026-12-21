import assert from "node:assert/strict";
import test from "node:test";
import { ClaudeStreamNormalizer } from "@main/providers/claude/streamNormalizer";
import { createCumulativeSpendMeter } from "@main/providers/turnSpend";
import { claudeAssistantMessage, claudeResult } from "./toolFixtures";

function finish(normalizer: ClaudeStreamNormalizer, totalCostUsd: number) {
  normalizer.accept(claudeAssistantMessage([{ type: "text", text: "Done", citations: null }]));
  const frame = normalizer.accept({ ...claudeResult("Done"), total_cost_usd: totalCostUsd }).find((entry) => entry.kind === "finished");
  assert.ok(frame?.kind === "finished");
  return frame;
}

test("Claude turns report their share of the session's running cost and the model that answered", () => {
  const spend = createCumulativeSpendMeter(0);
  const first = finish(new ClaudeStreamNormalizer(Date.now(), spend), 0.12);
  assert.deepEqual(first.cost, { amount: 0.12, currency: "USD" });
  assert.equal(first.servedModel, "fixture");
  const second = finish(new ClaudeStreamNormalizer(Date.now(), spend), 0.2);
  assert.ok(second.cost && Math.abs(second.cost.amount - 0.08) < 1e-9);
});

test("a zeroed crash total never resets the session's cost baseline", () => {
  const spend = createCumulativeSpendMeter(0);
  finish(new ClaudeStreamNormalizer(Date.now(), spend), 0.5);
  assert.equal(finish(new ClaudeStreamNormalizer(Date.now(), spend), 0).cost, undefined);
  assert.ok(Math.abs((finish(new ClaudeStreamNormalizer(Date.now(), spend), 0.7).cost?.amount ?? 0) - 0.2) < 1e-9);
});

test("without a session meter Claude reports no cost", () => {
  assert.equal(finish(new ClaudeStreamNormalizer(), 0.5).cost, undefined);
});
