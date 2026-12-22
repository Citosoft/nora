import { expect, it } from "vitest";
import { listTime, shortTime } from "@/state/relativeTime";

it("fits a message's age into a few characters", () => {
  const now = new Date("2026-12-22T12:00:00Z");
  expect(["2026-12-22T11:59:30Z", "2026-12-22T11:57:00Z", "2026-12-22T09:30:00Z", "nonsense"].map((at) => shortTime(at, now))).toEqual(["now", "3m", "2h", ""]);
  expect(shortTime("2026-12-20T12:00:00Z", now)).toBe(new Date("2026-12-20T12:00:00Z").toLocaleDateString(undefined, { weekday: "short" }));
});

it("lists chats by time today, then by day", () => {
  const now = new Date(2026, 11, 22, 9, 0);
  const at = (day: number, hour: number) => listTime(new Date(2026, 11, day, hour, 5).toISOString(), now);
  expect(at(22, 8)).toMatch(/8[:.]05/);
  expect(at(21, 23)).toBe("Yesterday");
  expect(at(18, 9)).toBe(new Date(2026, 11, 18).toLocaleDateString(undefined, { weekday: "long" }));
  expect(at(1, 9)).toMatch(/Dec/);
  expect(listTime("nonsense", now)).toBe("");
});
