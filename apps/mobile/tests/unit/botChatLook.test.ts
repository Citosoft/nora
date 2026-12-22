import { describe, expect, it } from "vitest";
import { BOT_AVATAR_PALETTES } from "@shared/bots/avatarOptions";
import type { TimelineItem } from "@shared/types/conversation/contracts.types";
import { botBubble } from "@/state/botAppearance";
import { chatTime } from "@/state/relativeTime";
import { withTimeDividers } from "@/state/timeDividers";
import { buildTimelineEntries } from "@/state/timelineEntries";

const said = (id: string, createdAt: string): TimelineItem => ({ kind: "message", id, runId: "run", role: "assistant", text: id, complete: true, createdAt });

const luminance = (hex: string): number => [1, 3, 5].map((start) => Number.parseInt(hex.slice(start, start + 2), 16) / 255)
  .map((value) => value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4)
  .reduce((sum, value, index) => sum + value * ([0.2126, 0.7152, 0.0722][index] ?? 0), 0);

describe("a bot's chat", () => {
  it("marks the start of the chat and each return after a pause, not every message", () => {
    const entries = withTimeDividers(buildTimelineEntries([said("a", "2026-12-20T08:00:00Z"), said("b", "2026-12-20T08:20:00Z"), said("c", "2026-12-20T11:00:00Z")]));
    expect(entries.map((entry) => entry.kind)).toEqual(["time", "item", "item", "time", "item"]);
    expect(withTimeDividers([])).toEqual([]);
  });

  it("names nearby days and dates older ones", () => {
    const now = new Date(2026, 11, 22, 9, 0);
    expect(chatTime(new Date(2026, 11, 22, 8, 0).toISOString(), now)).toMatch(/^Today /);
    expect(chatTime(new Date(2026, 11, 21, 23, 59).toISOString(), now)).toMatch(/^Yesterday /);
    expect(chatTime(new Date(2026, 11, 1, 8, 0).toISOString(), now)).toMatch(/Dec/);
    expect(chatTime("nonsense", now)).toBe("");
  });

  it("keeps bubble text readable on every bot colour in both themes", () => {
    for (const palette of BOT_AVATAR_PALETTES) for (const scheme of ["light", "dark"] as const) {
      const { background, text } = botBubble({ seed: 1, palette }, scheme);
      const [low, high] = [luminance(background), luminance(text)].sort((a, b) => a - b) as [number, number];
      expect((high + 0.05) / (low + 0.05), `${palette} ${scheme}`).toBeGreaterThanOrEqual(4.5);
    }
  });
});
