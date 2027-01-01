import { expect, test } from "vitest";
import { hexChannels } from "@/logic/grain";

test("reads the colours CSS gives, including ones the build has shortened", () => {
  expect(hexChannels(" #ff0000")).toEqual([1, 0, 0]);
  expect(hexChannels("#fff")).toEqual([1, 1, 1]);
  expect(hexChannels("#003366")).toEqual([0, 0.2, 0.4]);
});
