import assert from "node:assert/strict";
import test from "node:test";
import { createCumulativeSpendMeter } from "@main/providers/turnSpend";

test("a fresh session splits its running total into per-turn shares", () => {
  const meter = createCumulativeSpendMeter(0);
  meter.observe(0.25, "USD");
  assert.deepEqual(meter.settle(), { amount: 0.25, currency: "USD" });
  meter.observe(0.4, "usd");
  meter.observe(0.75, "USD");
  assert.deepEqual(meter.settle(), { amount: 0.5, currency: "USD" }, "only the latest total in a turn counts");
});

test("a turn with no report stays unknown and keeps the baseline", () => {
  const meter = createCumulativeSpendMeter(0);
  assert.equal(meter.settle(), undefined);
  meter.observe(1, "USD");
  assert.deepEqual(meter.settle(), { amount: 1, currency: "USD" });
});

test("a resumed session learns its baseline from the first turn without guessing that turn's share", () => {
  const meter = createCumulativeSpendMeter(null);
  meter.observe(3, "USD");
  assert.equal(meter.settle(), undefined);
  meter.observe(3.5, "USD");
  assert.deepEqual(meter.settle(), { amount: 0.5, currency: "USD" });
});

test("a reset, currency change or invalid total never produces a share", () => {
  const meter = createCumulativeSpendMeter(0);
  meter.observe(2, "USD"); meter.settle();
  meter.observe(0.1, "USD");
  assert.equal(meter.settle(), undefined, "a cleared session restarts its running total");
  meter.observe(0.3, "USD");
  assert.ok(Math.abs((meter.settle()?.amount ?? 0) - 0.2) < 1e-9);
  meter.observe(0.5, "EUR");
  assert.equal(meter.settle(), undefined);
  meter.observe(Number.NaN, "EUR");
  meter.observe(-1, "EUR");
  assert.equal(meter.settle(), undefined);
});
