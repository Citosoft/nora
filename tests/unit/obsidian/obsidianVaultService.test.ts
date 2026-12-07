import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import {
  buildObsidianUri,
  normalizeVaultRelativePath,
  parseObsidianSettings,
  resolveObsidianWorkspaceTarget
} from "@shared/obsidian/settings";
import { discoverObsidianVaults } from "@main/obsidian/discovery";
import {
  appendToMarkdownSection,
  mergeFrontmatterIntoMarkdown,
  parseObsidianMarkdown
} from "@main/obsidian/markdown";
import { createObsidianVaultService } from "@main/obsidian/vaultService";
import type { ObsidianSettings } from "@shared/types/obsidian/settings.types";

async function createTempDir(prefix: string): Promise<string> {
  return fs.mkdtemp(path.join(os.tmpdir(), prefix));
}

test("normalizeVaultRelativePath rejects traversal and .obsidian paths", () => {
  assert.equal(normalizeVaultRelativePath("Projects/nora-oss/Progress.md"), "Projects/nora-oss/Progress.md");
  assert.equal(normalizeVaultRelativePath("\\Projects\\nora-oss\\"), "Projects/nora-oss");
  assert.equal(normalizeVaultRelativePath("../secret.md"), null);
  assert.equal(normalizeVaultRelativePath("Projects/../secret.md"), null);
  assert.equal(normalizeVaultRelativePath(".obsidian/app.json"), null);
  assert.equal(normalizeVaultRelativePath("   "), null);
});

test("parseObsidianSettings deduplicates vaults and resolves workspace bindings", () => {
  const settings = parseObsidianSettings({
    enabled: true,
    vaults: [
      { id: "v1", name: "Main", path: "/tmp/vault-main" },
      { id: "v1", name: "Dup", path: "/tmp/vault-other" },
      { id: "v2", name: "Work", path: "/tmp/vault-work" }
    ],
    defaultVaultId: "v1",
    workspaceBindings: {
      "proj-a": {
        vaultId: null,
        folder: "Projects/nora-oss/",
        pinnedNotes: ["Projects/nora-oss/Overview.md", "../escape.md", "Projects/nora-oss/Overview.md"]
      },
      "proj-b": {
        vaultId: "v2",
        folder: null,
        pinnedNotes: []
      }
    },
    promptedWorkspaceIds: ["proj-a", "proj-a", "  "]
  });

  assert.equal(settings.vaults.length, 2);
  assert.equal(settings.defaultVaultId, "v1");
  assert.deepEqual(settings.promptedWorkspaceIds, ["proj-a"]);

  const targetA = resolveObsidianWorkspaceTarget(settings, "proj-a");
  assert.deepEqual(targetA, {
    vaultId: "v1",
    vaultName: "Main",
    vaultPath: "/tmp/vault-main",
    folder: "Projects/nora-oss",
    pinnedNotes: ["Projects/nora-oss/Overview.md"]
  });

  const targetB = resolveObsidianWorkspaceTarget(settings, "proj-b");
  assert.equal(targetB?.vaultId, "v2");
  assert.equal(targetB?.folder, null);

  assert.equal(
    buildObsidianUri("Main Vault", "Projects/nora-oss/Progress.md"),
    "obsidian://open?vault=Main%20Vault&file=Projects%2Fnora-oss%2FProgress"
  );
});

test("parseObsidianMarkdown, frontmatter merge, and heading append work cleanly", () => {
  const raw = [
    "---",
    "status: active",
    "tags:",
    "  - project",
    "  - nora",
    "---",
    "",
    "# Nora",
    "",
    "See [[Architecture]] and [[Roadmap#Q4|Q4 Plan]].",
    "",
    "## Progress",
    "",
    "- Initialized repo #milestone",
    "",
    "## Decisions",
    "",
    "- Keep it local"
  ].join("\n");

  const parsed = parseObsidianMarkdown(raw);
  assert.equal(parsed.frontmatter.status, "active");
  assert.deepEqual(parsed.frontmatter.tags, ["project", "nora"]);
  assert.deepEqual(parsed.wikilinks, ["Architecture", "Roadmap"]);
  assert.deepEqual(parsed.tags, ["project", "nora", "milestone"]);

  const merged = mergeFrontmatterIntoMarkdown(raw, { status: "shipped", owner: "Daniel" });
  const reparsed = parseObsidianMarkdown(merged);
  assert.equal(reparsed.frontmatter.status, "shipped");
  assert.equal(reparsed.frontmatter.owner, "Daniel");
  assert.deepEqual(reparsed.frontmatter.tags, ["project", "nora"]);

  const appended = appendToMarkdownSection(raw, "- Added Obsidian MCP tools", "Progress");
  assert.match(appended, /- Initialized repo #milestone\n- Added Obsidian MCP tools\n\n## Decisions/);

  const appendedNewHeading = appendToMarkdownSection(raw, "- Follow up later", "Open Questions");
  assert.match(appendedNewHeading, /## Open Questions\n\n- Follow up later\n$/);
});

test("discoverObsidianVaults parses obsidian.json and checks directory existence", async () => {
  const root = await createTempDir("nora-obsidian-discover-");
  try {
    const existingVault = path.join(root, "MyVault");
    await fs.mkdir(existingVault, { recursive: true });
    const configPath = path.join(root, "obsidian.json");
    await fs.writeFile(configPath, JSON.stringify({
      vaults: {
        abc: { path: existingVault, open: true },
        missing: { path: path.join(root, "DoesNotExist") }
      }
    }), "utf8");

    const vaults = await discoverObsidianVaults(configPath);
    assert.equal(vaults.length, 2);
    assert.equal(vaults[0]?.name, "MyVault");
    assert.equal(vaults[0]?.exists, true);
    assert.equal(vaults[0]?.open, true);
    assert.equal(vaults[1]?.exists, false);
  } finally {
    await fs.rm(root, { recursive: true, force: true });
  }
});

test("ObsidianVaultService lists, searches, reads, writes, appends, and blocks vault escape", async () => {
  const root = await createTempDir("nora-obsidian-vault-");
  const outside = await createTempDir("nora-obsidian-outside-");
  try {
    await fs.mkdir(path.join(root, ".obsidian"), { recursive: true });
    await fs.writeFile(path.join(root, ".obsidian", "app.json"), "{}", "utf8");
    await fs.writeFile(path.join(outside, "secret.md"), "top secret", "utf8");
    await fs.symlink(path.join(outside, "secret.md"), path.join(root, "escape-link.md"));

    const settings: ObsidianSettings = {
      enabled: true,
      vaults: [{ id: "main", name: "Main", path: root }],
      defaultVaultId: "main",
      workspaceBindings: {
        "proj-1": {
          vaultId: "main",
          folder: "Projects/nora-oss",
          pinnedNotes: ["Projects/nora-oss/Overview.md"]
        }
      },
      promptedWorkspaceIds: []
    };

    const service = createObsidianVaultService({ getSettings: () => settings });

    const created = await service.writeNote({
      path: "Projects/nora-oss/Overview",
      content: "# Nora Overview\n\nTracking [[Progress]].\n",
      frontmatter: { status: "active", tags: ["nora"] }
    }, "proj-1");
    assert.equal(created.created, true);
    assert.equal(created.path, "Projects/nora-oss/Overview.md");

    // Writing outside the project subfolder (anywhere in the vault) is allowed.
    const inboxNote = await service.writeNote({
      path: "Inbox/QuickNote.md",
      content: "General idea #inbox\n"
    }, "proj-1");
    assert.equal(inboxNote.path, "Inbox/QuickNote.md");

    // Default listNotes scopes to the workspace subfolder.
    const scopedList = await service.listNotes({}, "proj-1");
    assert.equal(scopedList.folder, "Projects/nora-oss");
    assert.deepEqual(scopedList.notes.map((n) => n.path), ["Projects/nora-oss/Overview.md"]);

    // Passing folder="" lists the entire vault (excluding .obsidian and escaped symlinks).
    const fullList = await service.listNotes({ folder: "" }, "proj-1");
    assert.equal(fullList.folder, null);
    assert.deepEqual(fullList.notes.map((n) => n.path).sort(), [
      "Inbox/QuickNote.md",
      "Projects/nora-oss/Overview.md"
    ]);

    // Append under a heading creates the heading if missing, then appends cleanly.
    await service.appendNote({
      path: "Projects/nora-oss/Overview.md",
      heading: "Progress",
      content: "- Shipped Obsidian integration"
    }, "proj-1");

    const detail = await service.readNote({ path: "Projects/nora-oss/Overview.md" }, "proj-1");
    assert.match(detail.content, /## Progress\n\n- Shipped Obsidian integration/);
    assert.deepEqual(detail.wikilinks, ["Progress"]);
    assert.deepEqual(detail.tags, ["nora"]);

    // Search finds content & tags.
    const searchHits = await service.searchNotes({ query: "Obsidian integration" }, "proj-1");
    assert.equal(searchHits.hits.length, 1);
    assert.equal(searchHits.hits[0]?.path, "Projects/nora-oss/Overview.md");

    // Pinned notes digest includes the pinned note.
    const digest = await service.readPinnedNotesDigest("proj-1");
    assert.ok(digest);
    assert.match(digest, /Pinned Obsidian notes/);
    assert.match(digest, /Nora Overview/);

    // Security: path traversal, .obsidian, and symlink escapes are rejected.
    await assert.rejects(() => service.readNote({ path: "../secret.md" }, "proj-1"), /Invalid Obsidian vault path/);
    await assert.rejects(() => service.readNote({ path: ".obsidian/app.json" }, "proj-1"), /Invalid Obsidian vault path/);
    await assert.rejects(() => service.readNote({ path: "escape-link.md" }, "proj-1"), /points outside the Obsidian vault/);

    // Folder creation succeeds inside vault and rejects invalid paths.
    const createdFolder = await service.createFolder("main", "Projects/new-app");
    assert.equal(createdFolder, "Projects/new-app");
    const structure = await service.listVaultStructure("main");
    assert.ok(structure.folders.includes("Projects/new-app"));
    await assert.rejects(() => service.createFolder("main", "../escape"), /Invalid Obsidian vault path/);
  } finally {
    await fs.rm(root, { recursive: true, force: true });
    await fs.rm(outside, { recursive: true, force: true });
  }
});
