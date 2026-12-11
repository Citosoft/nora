import assert from "node:assert/strict";
import test from "node:test";
import { touchRecentId } from "@/components/app/logic/recentlyActiveIds";

test("touching an id moves it to the front without duplicates", () => {
  assert.deepEqual(touchRecentId(["a", "b", "c"], "c", 4), ["c", "a", "b"]);
});

test("the list is capped so the least recently active id is released", () => {
  assert.deepEqual(touchRecentId(["a", "b", "c"], "d", 3), ["d", "a", "b"]);
});
