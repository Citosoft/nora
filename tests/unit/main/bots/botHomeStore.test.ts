import assert from "node:assert/strict";
import { existsSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import type { TestContext } from "node:test";
import { createBotHomeStore } from "@main/bots/home/store";
import { createSharedBotLibrary } from "@main/bots/sharedBotLibrary";
import type { NativeWorkspace } from "@shared/types/personalization/workspaces.types";
import { bot } from "../../shared/bots/fixtures";

function tempDir(t: TestContext, prefix: string): string {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

test("bot home store manages standard SOUL/USER/MEMORY/TOOLS/HEARTBEAT/BOOTSTRAP files and global USER.md", async (t) => {
  const noraRoot = tempDir(t, "nora-home-");
  const changed: string[] = [];
  const store = createBotHomeStore({ noraRoot, now: () => new Date("2026-12-03T10:15:00.000Z"), onChanged: (id) => changed.push(id) });

  await store.writeFile("ada", "SOUL.md", "# Ada\nDirect and rigorous.", null);
  await store.writeFile("ada", "MEMORY.md", "## Preferences\n- Prefers concise summaries.", null);
  await store.writeFile("ada", "global-user", "# User\nStaff engineer working on Nora.", null);
  await store.writeFile("ada", "BOOTSTRAP.md", "# Onboarding\nAsk three questions.", null);

  const snap = await store.snapshot("ada", null);
  assert.equal(snap.globalUserContent, "# User\nStaff engineer working on Nora.");
  assert.equal(snap.files.find((f) => f.name === "SOUL.md")?.content, "# Ada\nDirect and rigorous.");
  assert.equal(snap.files.find((f) => f.name === "MEMORY.md")?.exists, true);
  assert.equal(snap.files.find((f) => f.name === "BOOTSTRAP.md")?.exists, true);
  assert.equal(existsSync(join(noraRoot, "bots", "ada", "SOUL.md")), true);
  assert.equal(existsSync(join(noraRoot, "USER.md")), true);

  assert.equal(await store.deleteFile("ada", "BOOTSTRAP.md", null), true);
  assert.equal(await store.readFile("ada", "BOOTSTRAP.md", null), null);
  assert.ok(changed.length >= 5);
});

test("shared workspace bots keep repo-safe files in .nora/bots/<id>/ and personal memory strictly local", async (t) => {
  const noraRoot = tempDir(t, "nora-home-");
  const workspaceRoot = tempDir(t, "nora-ws-");
  const store = createBotHomeStore({ noraRoot });

  await store.writeFile("ada", "SOUL.md", "Shared soul", workspaceRoot);
  await store.writeFile("ada", "HEARTBEAT.md", "Check open PRs", workspaceRoot);
  await store.writeFile("ada", "MEMORY.md", "Personal private memory", workspaceRoot);
  await store.writeFile("ada", "USER.md", "Private user prefs", workspaceRoot);

  assert.equal(readFileSync(join(workspaceRoot, ".nora", "bots", "ada", "SOUL.md"), "utf8"), "Shared soul");
  assert.equal(readFileSync(join(workspaceRoot, ".nora", "bots", "ada", "HEARTBEAT.md"), "utf8"), "Check open PRs");
  assert.equal(existsSync(join(workspaceRoot, ".nora", "bots", "ada", "MEMORY.md")), false);
  assert.equal(existsSync(join(workspaceRoot, ".nora", "bots", "ada", "USER.md")), false);
  assert.equal(readFileSync(join(noraRoot, "bots", "ada", "MEMORY.md"), "utf8"), "Personal private memory");
  assert.equal(readFileSync(join(noraRoot, "bots", "ada", "USER.md"), "utf8"), "Private user prefs");
});

test("bot home skills and daily episodic logs support CRUD and markdown search", async (t) => {
  const noraRoot = tempDir(t, "nora-home-");
  const workspaceRoot = tempDir(t, "nora-ws-");
  const store = createBotHomeStore({ noraRoot, now: () => new Date("2026-12-03T14:30:00.000Z") });

  await store.saveSkill("ada", "release-check", "---\nname: Release Check\ndescription: Verify changelog and build before tagging.\n---\n# Steps\n1. Check tests.", workspaceRoot);
  await store.saveSkill("ada", "local-only", "# Local Skill\nHelpful local workflow.", null);
  const skills = await store.listSkills("ada", workspaceRoot);
  assert.deepEqual(skills.map((s) => [s.id, s.name, s.location]), [
    ["local-only", "Local Skill", "local"],
    ["release-check", "Release Check", "shared"]
  ]);
  assert.equal(skills[1]?.description, "Verify changelog and build before tagging.");

  await store.writeFile("ada", "MEMORY.md", "## Decisions\n- Ship iOS push notifications first.", null);
  const appended = await store.appendDailyLog("ada", "Completed PR review for checkout flow.");
  assert.equal(appended.date, "2026-12-03");
  assert.match(appended.line, /\[14:30 UTC\] Completed PR review for checkout flow\./);

  const recent = await store.recentDailyLogs("ada", 2);
  assert.equal(recent.length, 1);
  assert.match(recent[0].content, /Completed PR review/);

  const hits = await store.searchMarkdownMemory("ada", "checkout push", 5);
  assert.ok(hits.some((hit) => hit.source === "MEMORY.md" && hit.text.includes("push notifications")));
  assert.ok(hits.some((hit) => hit.source === "memory/2026-12-03.md" && hit.text.includes("checkout flow")));

  assert.equal(await store.deleteSkill("ada", "local-only", workspaceRoot), true);
  assert.equal((await store.listSkills("ada", workspaceRoot)).length, 1);
});

test("syncFromBotSave writes SOUL.md and optionally seeds BOOTSTRAP.md", async (t) => {
  const noraRoot = tempDir(t, "nora-home-");
  const store = createBotHomeStore({ noraRoot });
  await store.syncFromBotSave(bot("ada", { kind: "global" }, { instructions: "Review PRs thoroughly." }), null, { seedBootstrap: true });
  assert.match(await store.readFile("ada", "SOUL.md", null) ?? "", /Review PRs thoroughly\./);
  assert.match(await store.readFile("ada", "BOOTSTRAP.md", null) ?? "", /First-Chat Onboarding/);
});

test("sharedBotLibrary reads directory-backed shared bots (.nora/bots/<id>/bot.json + SOUL.md) alongside legacy .md files", async (t) => {
  const dir = tempDir(t, "nora-shared-");
  const workspace: NativeWorkspace = { id: "w", name: "W", kind: "folder", workspace: { environmentId: "local", projectId: "w", checkoutId: "c", path: dir, branch: "", access: "write" } };
  mkdirSync(join(dir, ".nora", "bots", "reviewer"), { recursive: true });
  writeFileSync(join(dir, ".nora", "bots", "reviewer", "bot.json"), JSON.stringify({
    name: "Reviewer",
    role: "Code reviewer",
    binding: { kind: "claude", model: "sonnet" },
    capabilities: { defaultAccess: "read", disallowedTools: ["Bash"], canManageRoutines: false },
    revision: 2
  }));
  writeFileSync(join(dir, ".nora", "bots", "reviewer", "SOUL.md"), "# Reviewer\nAlways check security boundaries.");
  writeFileSync(join(dir, ".nora", "bots", "legacy.md"), "---\nname: Legacy\nprovider: claude\nmodel: sonnet\ndefault-access: read\n---\nLegacy instructions");

  const library = createSharedBotLibrary();
  await library.refresh([workspace]);
  const [set] = library.list();
  assert.deepEqual(set.problems, []);
  const reviewer = set.bots.find((b) => b.id === "reviewer");
  const legacy = set.bots.find((b) => b.id === "legacy");
  assert.ok(reviewer);
  assert.equal(reviewer.instructions, "# Reviewer\nAlways check security boundaries.");
  assert.deepEqual(reviewer.capabilities, { defaultAccess: "read", disallowedTools: ["Bash"], canManageRoutines: false });
  assert.ok(legacy);
  assert.equal(legacy.capabilities?.defaultAccess, "read");

  // Updating a directory-backed shared bot updates its bot.json and SOUL.md in place.
  await library.write(workspace, { ...reviewer, instructions: "Updated soul", revision: 3 });
  assert.match(readFileSync(join(dir, ".nora", "bots", "reviewer", "SOUL.md"), "utf8"), /Updated soul/);
  assert.match(readFileSync(join(dir, ".nora", "bots", "reviewer", "bot.json"), "utf8"), /"revision": 3/);
});
