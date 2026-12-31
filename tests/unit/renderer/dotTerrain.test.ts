import assert from "node:assert/strict";
import { test } from "node:test";
import {
  buildDotTerrainGrid,
  DOT_TERRAIN_GLOW_FADE_MS,
  dotTerrainAlphaBucket,
  dotTerrainCellAt,
  dotTerrainCellKey,
  dotTerrainCellOpacity,
  dotTerrainGlowLevel,
  isDotTerrainOccludedByModal,
  isDotTerrainPointerInsideHost,
  THREAD_BACKDROP_LOOK
} from "@/components/app/logic/dotTerrain";

test("the cursor maps to the cell it is over, counting a gap as the cell before it, and nothing outside the area", () => {
  assert.deepEqual(dotTerrainCellAt(0, 0, 200, 100), { column: 0, row: 0 });
  assert.deepEqual(dotTerrainCellAt(12, 23, 200, 100), { column: 1, row: 2 });
  assert.deepEqual(dotTerrainCellAt(9, 9, 200, 100), { column: 0, row: 0 });
  assert.equal(dotTerrainCellAt(-1, 10, 200, 100), null);
  assert.equal(dotTerrainCellAt(10, 100, 200, 100), null);
});

test("cell keys are unique per cell", () => {
  assert.notEqual(dotTerrainCellKey({ column: 1, row: 0 }), dotTerrainCellKey({ column: 0, row: 1 }));
});

test("a lit cell stays full while hovered, then eases out over the fade window", () => {
  assert.equal(dotTerrainGlowLevel(500, Number.POSITIVE_INFINITY), 1);
  assert.equal(dotTerrainGlowLevel(1000, 1000), 1);
  const halfway = dotTerrainGlowLevel(1000 + DOT_TERRAIN_GLOW_FADE_MS / 2, 1000);
  assert.ok(halfway > 0 && halfway < 0.5);
  assert.equal(dotTerrainGlowLevel(1000 + DOT_TERRAIN_GLOW_FADE_MS, 1000), 0);
});

test("the faint floor spans the full width, even at a thread's dimmed intensity, while ridges fade at the edges", () => {
  const grid = buildDotTerrainGrid(600, 300, THREAD_BACKDROP_LOOK.conversation);
  for (let column = 0; column < grid.columns; column++) {
    assert.ok(dotTerrainAlphaBucket(dotTerrainCellOpacity(grid, column, 0, 0)) > 0, `column ${column} drops the floor`);
  }
  const middle = Math.floor(grid.columns / 2);
  assert.ok(dotTerrainCellOpacity(grid, 0, 0, 0.45) < dotTerrainCellOpacity(grid, middle, 0, 0.45));
});

test("thread backdrop presets stay softened for both new and active threads, with conversations dimmer than greetings", () => {
  const { greeting, conversation } = THREAD_BACKDROP_LOOK;
  assert.ok(greeting.intensity > 0 && greeting.intensity < 1);
  assert.ok(conversation.intensity > 0 && conversation.intensity < greeting.intensity);
  assert.ok(greeting.glowIntensity > 0 && greeting.glowIntensity < 1);
  assert.ok(conversation.glowIntensity > 0 && conversation.glowIntensity < greeting.glowIntensity);
  const greetingGrid = buildDotTerrainGrid(600, 300, greeting);
  assert.equal(dotTerrainCellOpacity(greetingGrid, Math.floor(greetingGrid.columns / 2), Math.floor(greetingGrid.rows * 0.44), 0.45), 0);
  assert.ok(dotTerrainAlphaBucket(dotTerrainCellOpacity(greetingGrid, Math.floor(greetingGrid.columns / 2), greetingGrid.rows - 1, 0.45)) > 0);
});

test("modal occlusion pauses the terrain only when an ancestor is hidden or inert", () => {
  assert.equal(isDotTerrainOccludedByModal(null), false);
  assert.equal(isDotTerrainOccludedByModal({ closest: () => null }), false);
  assert.equal(isDotTerrainOccludedByModal({ closest: (selector) => (selector.includes("data-aria-hidden") ? {} : null) }), true);
});

test("pointer tracking ignores targets outside the terrain host or inside a dialog", () => {
  const insideTarget = { closest: () => null } as unknown as EventTarget;
  const dialogTarget = { closest: (selector: string) => (selector.includes('role="dialog"') ? {} : null) } as unknown as EventTarget;
  const outsideTarget = { closest: () => null } as unknown as EventTarget;
  const host = { contains: (node: Node | null) => node === (insideTarget as unknown as Node) || node === (dialogTarget as unknown as Node) };

  assert.equal(isDotTerrainPointerInsideHost(host, insideTarget), true);
  assert.equal(isDotTerrainPointerInsideHost(host, outsideTarget), false);
  assert.equal(isDotTerrainPointerInsideHost(host, dialogTarget), false);
  assert.equal(isDotTerrainPointerInsideHost(null, insideTarget), false);
  assert.equal(isDotTerrainPointerInsideHost(host, null), false);
});
