import assert from "node:assert/strict";
import test from "node:test";
import { createDueTimer, MAX_TIMER_MS } from "@main/scheduling/dueTimer";

function setup(dueTimes: number[], onDue: () => void = () => {}) {
  const state = { now: 0, errors: [] as unknown[], timers: [] as { delay: number; fire: () => void; cancelled: boolean }[] };
  const timer = createDueTimer({
    clock: () => state.now,
    schedule: (callback, delay) => {
      const entry = { delay, fire: callback, cancelled: false };
      state.timers.push(entry);
      return () => { entry.cancelled = true; };
    },
    dueTimes: () => dueTimes,
    onDue,
    onError: (error) => state.errors.push(error)
  });
  return { state, timer };
}

test("arms one timer for the earliest due instant", () => {
  const { state, timer } = setup([5_000, 2_000, 9_000]);
  timer.arm();
  assert.deepEqual(state.timers.map((t) => t.delay), [2_000]);
});

test("does not arm without due instants and clamps past instants to zero", () => {
  const none = setup([]);
  none.timer.arm();
  assert.equal(none.state.timers.length, 0);
  const past = setup([-10]);
  past.timer.arm();
  assert.equal(past.state.timers[0].delay, 0);
});

test("re-arming cancels the previous timer and cancel() stops it", () => {
  const { state, timer } = setup([1_000]);
  timer.arm(); timer.arm();
  assert.equal(state.timers[0].cancelled, true);
  timer.cancel();
  assert.equal(state.timers[1].cancelled, true);
});

test("long waits step in at most MAX_TIMER_MS", () => {
  const due = [3 * 24 * 60 * 60_000];
  let fired = 0;
  const { state, timer } = setup(due, () => { fired += 1; timer.arm(); });
  timer.arm();
  assert.equal(state.timers[0].delay, MAX_TIMER_MS);
  state.now += MAX_TIMER_MS;
  state.timers[0].fire();
  assert.equal(fired, 1);
  assert.equal(state.timers[1].delay, MAX_TIMER_MS);
});

test("a throwing onDue is reported and the timer re-arms", () => {
  const { state, timer } = setup([1_000], () => { throw new Error("boom"); });
  timer.arm();
  state.timers[0].fire();
  assert.equal(state.errors.length, 1);
  assert.equal(state.timers.length, 2);
  assert.equal(state.timers[1].cancelled, false);
});
