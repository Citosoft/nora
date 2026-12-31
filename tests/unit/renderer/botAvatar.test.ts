import assert from "node:assert/strict";
import test from "node:test";
import { BOT_AVATAR_PALETTES, BOT_AVATAR_SHAPES } from "@shared/bots/contracts";
import { BOT_BODY_COVER, botBodyPaint } from "@shared/bots/avatar/body";
import { BOT_AVATAR_SURFACES } from "@shared/bots/avatar/palettes";
import { botShapeGeometry } from "@shared/bots/avatar/shapes";
import { botFaceStyle, resolveBotAvatar } from "@shared/bots/avatar/resolve";
import { botFaceEyes } from "@shared/bots/avatar/face";
import { botConversationState } from "@/components/app/logic/botConversationState";
import { botAvatarStateForStatus } from "@/components/app/logic/botThreads";
import type { ConversationHeader } from "@shared/types/conversation/queries.types";
import type { TimelineItem } from "@shared/types/conversation/contracts.types";

test("every shape is a closed outline that fits the avatar box", () => {
  for (const shape of BOT_AVATAR_SHAPES) {
    const { path } = botShapeGeometry(shape);
    assert.match(path, /^M[\d.,L]+Z$/, shape);
    const numbers = path.slice(1, -1).split(/[L,]/).map(Number);
    assert.ok(numbers.every((value) => value >= 15 && value <= 86), shape);
    assert.equal(botShapeGeometry(shape), botShapeGeometry(shape));
  }
});

test("a seed always resolves to the same avatar, and pinning one part leaves the others", () => {
  const seeded = resolveBotAvatar({ seed: 123 });
  assert.deepEqual(resolveBotAvatar({ seed: 123 }), seeded);
  const pinned = resolveBotAvatar({ seed: 123, shape: seeded.shape === "heart" ? "ghost" : "heart" });
  assert.equal(pinned.palette, seeded.palette);
  assert.equal(pinned.eyes, seeded.eyes);
  assert.notEqual(pinned.shape, seeded.shape);
  const variety = new Set(Array.from({ length: 200 }, (_, seed) => resolveBotAvatar({ seed }).shape));
  assert.ok(variety.size > BOT_AVATAR_SHAPES.length / 2);
  assert.deepEqual(botFaceStyle(seeded), botFaceStyle(resolveBotAvatar({ seed: 123 })));
});

test("active states keep open eyes while failed and settled draw lines", () => {
  const style = { eyes: "dot" as const, gap: 11 };
  for (const state of ["idle", "thinking", "working", "searching", "speaking", "waiting"] as const) {
    const eyes = botFaceEyes(style, state);
    assert.equal(eyes.kind, "open", state);
    assert.deepEqual(eyes.kind === "open" && eyes.eyes.map((eye) => eye.shape.kind === "circle" && eye.shape.cx), [39, 61]);
  }
  const failed = botFaceEyes(style, "failed"), settled = botFaceEyes(style, "settled");
  assert.ok(failed.kind === "line" && failed.paths.every((path) => path.endsWith("h10")));
  assert.ok(settled.kind === "line" && settled.paths.every((path) => path.includes("q6 5 12 0")));
});

test("radially symmetric shapes opt into spin while directional shapes stay upright", () => {
  for (const shape of ["squircle", "flower", "clover", "sparkle", "star", "pentagon", "hexagon"] as const) {
    assert.equal(botShapeGeometry(shape).spin, true, shape);
  }
  for (const shape of ["heart", "ghost", "shield", "drop", "cloud", "triangle"] as const) {
    assert.equal(botShapeGeometry(shape).spin, false, shape);
  }
});

test("botConversationState and thread status distinguish searching, working, thinking and speaking", () => {
  const activeRun = { id: "run-1", conversationId: "conv-1", state: "running" as const, createdAt: "2026-01-01T00:00:00Z", updatedAt: "2026-01-01T00:00:00Z", failure: null };
  const header = { conversation: { id: "conv-1", archivedAt: null }, pendingRequests: [], activeRuns: [activeRun] } as unknown as ConversationHeader;
  const searchTool = { kind: "tool", id: "t-1", runId: "run-1", state: "running", details: { category: "search" } } as unknown as TimelineItem;
  const cmdTool = { kind: "tool", id: "t-2", runId: "run-1", state: "running", details: { category: "command" } } as unknown as TimelineItem;
  const reasoning = { kind: "reasoning", id: "r-1", runId: "run-1", complete: false, text: "hmm" } as unknown as TimelineItem;
  const reply = { kind: "message", id: "m-1", runId: "run-1", role: "assistant", complete: false, text: "Hi" } as unknown as TimelineItem;
  assert.equal(botConversationState(header, [searchTool], null), "searching");
  assert.equal(botConversationState(header, [cmdTool], null), "working");
  assert.equal(botConversationState(header, [reasoning], null), "thinking");
  assert.equal(botConversationState(header, [reply], null), "speaking");
  assert.equal(botAvatarStateForStatus("Working"), "working");
  assert.equal(botAvatarStateForStatus("Queued"), "thinking");
});

test("each eye style draws its own open shape, centred on the eye position", () => {
  const centre = (eyes: ReturnType<typeof botFaceEyes>): number[] => eyes.kind === "open"
    ? eyes.eyes.map(({ shape }) => shape.kind === "circle" ? shape.cx : shape.x + shape.width / 2) : [];
  const oval = botFaceEyes({ eyes: "oval", gap: 10 }, "idle"), pupil = botFaceEyes({ eyes: "pupil", gap: 10 }, "idle");
  assert.ok(oval.kind === "open" && oval.eyes[0].shape.kind === "rect" && oval.eyes[0].shape.height > oval.eyes[0].shape.width);
  assert.ok(pupil.kind === "open" && pupil.eyes[0].shape.kind === "rect" && pupil.eyes[0].shape.width > pupil.eyes[0].shape.height);
  assert.deepEqual(centre(oval), [40, 60]);
  assert.deepEqual(centre(pupil), [40, 60]);
  const style = botFaceStyle(resolveBotAvatar({ seed: 7 }));
  assert.ok(style.gap >= 10 && style.gap <= 13 && style.blinkDelaySeconds >= 0 && style.blinkDelaySeconds < 4);
});

test("the lit body covers every shape at any angle, so none shows a gap while it spins", () => {
  for (const shape of BOT_AVATAR_SHAPES) {
    const points = botShapeGeometry(shape).path.slice(1, -1).split("L").map((point) => point.split(",").map(Number));
    assert.ok(points.every(([x = 0, y = 0]) => Math.hypot(x - BOT_BODY_COVER.cx, y - BOT_BODY_COVER.cy) < BOT_BODY_COVER.r), shape);
  }
});

test("a body is lit across its own bounds, however narrow the shape", () => {
  const pill = botShapeGeometry("pill"), egg = botShapeGeometry("egg");
  assert.ok(pill.bounds.width > pill.bounds.height && egg.bounds.height > egg.bounds.width);
  const { x, y, width, height } = pill.bounds;
  assert.equal(botBodyPaint(pill, "teal").gradientTransform, `translate(${x} ${y}) scale(${width} ${height})`);
});

test("eyes stand out from the body in every colour", () => {
  const luminance = (hex: string): number => [1, 3, 5].map((start) => Number.parseInt(hex.slice(start, start + 2), 16) / 255)
    .map((value) => value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4)
    .reduce((sum, value, index) => sum + value * ([0.2126, 0.7152, 0.0722][index] ?? 0), 0);
  for (const palette of BOT_AVATAR_PALETTES) {
    const { body, ink } = BOT_AVATAR_SURFACES[palette];
    assert.ok((luminance(body) + 0.05) / (luminance(ink) + 0.05) >= 4.5, palette);
  }
});
