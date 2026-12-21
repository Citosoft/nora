import { buildGreeting } from "@/components/app/logic/work-home/greeting";
import assert from "node:assert/strict";
import test from "node:test";

const at = (hour: number) => new Date(2026, 11, 14, hour, 30);

test("buildGreeting changes at 5, 12 and 18 o'clock", () => {
  assert.equal(buildGreeting(at(4), ""), "Good evening.");
  assert.equal(buildGreeting(at(5), ""), "Good morning.");
  assert.equal(buildGreeting(at(11), ""), "Good morning.");
  assert.equal(buildGreeting(at(12), ""), "Good afternoon.");
  assert.equal(buildGreeting(at(17), ""), "Good afternoon.");
  assert.equal(buildGreeting(at(18), ""), "Good evening.");
});

test("buildGreeting uses only the first word of the display name", () => {
  assert.equal(buildGreeting(at(9), "  Sam  Rivera "), "Good morning, Sam.");
});
