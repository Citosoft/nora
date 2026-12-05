import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { buildBotHomeContext } from "@main/bots/home/context";
import { createBotHomeDelivery } from "@main/bots/home/delivery";
import { createBotHomeStore } from "@main/bots/home/store";

test("buildBotHomeContext layers SOUL.md, global+bot USER.md, TOOLS.md, MEMORY.md, daily logs, skills index and BOOTSTRAP.md", async (t) => {
  const noraRoot = mkdtempSync(join(tmpdir(), "nora-ctx-"));
  t.after(() => rmSync(noraRoot, { recursive: true, force: true }));
  const store = createBotHomeStore({ noraRoot, now: () => new Date("2026-12-03T12:00:00.000Z") });

  await store.writeFile("ada", "SOUL.md", "Updated soul principles.", null);
  await store.writeFile("ada", "global-user", "User likes concise bullet lists.", null);
  await store.writeFile("ada", "USER.md", "Prioritize backend latency for Ada.", null);
  await store.writeFile("ada", "TOOLS.md", "Prefer rg over grep.", null);
  await store.writeFile("ada", "MEMORY.md", "## Decisions\n- Use SQLite WAL mode.", null);
  await store.writeFile("ada", "BOOTSTRAP.md", "Ask 3 onboarding questions.", null);
  await store.appendDailyLog("ada", "Audited bot home design.");
  await store.saveSkill("ada", "triage", "---\nname: Issue Triage\ndescription: Categorize incoming issues.\n---\nDetailed steps.", null);

  const bundle = await buildBotHomeContext(store, "ada", null, "Older frozen snapshot instructions.");
  assert.ok(bundle?.guidance);
  assert.match(bundle.guidance, /Live SOUL\.md[\s\S]*Updated soul principles\./);
  assert.match(bundle.guidance, /Global user profile[\s\S]*concise bullet lists/);
  assert.match(bundle.guidance, /Bot-specific user notes[\s\S]*backend latency/);
  assert.match(bundle.guidance, /TOOLS\.md[\s\S]*Prefer rg/);
  assert.match(bundle.guidance, /MEMORY\.md[\s\S]*SQLite WAL mode/);
  assert.match(bundle.guidance, /2026-12-03[\s\S]*Audited bot home design/);
  assert.match(bundle.guidance, /triage \(Issue Triage\): Categorize incoming issues\./);
  assert.doesNotMatch(bundle.guidance, /Detailed steps\./, "skills use progressive disclosure (index only)");
  assert.match(bundle.guidance, /ACTIVE ONBOARDING \(BOOTSTRAP\.md/);
});

test("createBotHomeDelivery freezes initial guidance and emits prompt-cache-safe deltas only on changes", async (t) => {
  const noraRoot = mkdtempSync(join(tmpdir(), "nora-delivery-"));
  t.after(() => rmSync(noraRoot, { recursive: true, force: true }));
  const store = createBotHomeStore({ noraRoot, now: () => new Date("2026-12-03T12:00:00.000Z") });
  const delivery = createBotHomeDelivery();

  await store.writeFile("ada", "MEMORY.md", "Initial fact.", null);
  await store.writeFile("ada", "BOOTSTRAP.md", "Welcome!", null);

  const firstBundle = await buildBotHomeContext(store, "ada", null, "");
  const turn1 = delivery.forRun("thread-1", firstBundle);
  assert.ok(turn1.guidance?.includes("Initial fact."));
  assert.equal(turn1.turnUpdate, null);

  // Second turn with no changes keeps system guidance fixed and sends no turn delta.
  const turn2 = delivery.forRun("thread-1", firstBundle);
  assert.equal(turn2.guidance, turn1.guidance);
  assert.equal(turn2.turnUpdate, null);

  // Editing MEMORY.md and deleting BOOTSTRAP.md emits one compact delta without mutating cached guidance.
  await store.writeFile("ada", "MEMORY.md", "Updated fact.", null);
  await store.deleteFile("ada", "BOOTSTRAP.md", null);
  const changedBundle = await buildBotHomeContext(store, "ada", null, "");
  const turn3 = delivery.forRun("thread-1", changedBundle);
  assert.equal(turn3.guidance, turn1.guidance);
  assert.ok(turn3.turnUpdate);
  assert.match(turn3.turnUpdate, /<nora_bot_home_update>/);
  assert.match(turn3.turnUpdate, /Updated fact\./);
  assert.match(turn3.turnUpdate, /Removed sections: BOOTSTRAP\.md/);

  // Another turn with the same changed state does not repeat the delta.
  const turn4 = delivery.forRun("thread-1", changedBundle);
  assert.equal(turn4.turnUpdate, null);
});
