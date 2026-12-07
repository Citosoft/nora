import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import { migrateLegacyWorkspaceIds } from "@main/personalization/migrateWorkspaceIds";
import { DEFAULT_APP_SETTINGS, type AppSettings } from "@shared/appTypes";

test("migrateLegacyWorkspaceIds unifies workspaces, SQLite stores, JSON stores, and settings idempotently", async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "nora-ws-migrate-"));
  t.after(() => rm(dir, { recursive: true, force: true }));

  const oldId = "native-uuid-1";
  const shellId = "shell-proj-1";

  // 1. Legacy native-workspaces.json with shellProjectId
  await writeFile(join(dir, "native-workspaces.json"), JSON.stringify({
    version: 1,
    workspaces: [
      {
        id: "personal:local",
        name: "Personal",
        kind: "personal",
        workspace: {
          projectId: "personal:local",
          environmentId: "local",
          checkoutId: "registration:personal:local",
          path: "/tmp/personal",
          branch: "",
          access: "write",
          versionControl: "none"
        }
      },
      {
        id: oldId,
        name: "Nora",
        shellProjectId: shellId,
        kind: "repository",
        workspace: {
          projectId: oldId,
          environmentId: "local",
          checkoutId: `registration:${oldId}`,
          path: "/tmp/nora",
          branch: "main",
          access: "write",
          versionControl: "git"
        },
        checkouts: [
          {
            projectId: oldId,
            environmentId: "local",
            checkoutId: `registration:${oldId}:/tmp/nora-wt`,
            path: "/tmp/nora-wt",
            branch: "feature",
            access: "write",
            versionControl: "git"
          }
        ]
      }
    ]
  }), "utf8");

  // 2. execution.sqlite
  const execDb = new DatabaseSync(join(dir, "execution.sqlite"));
  execDb.exec(`
    CREATE TABLE conversation_heads (id TEXT PRIMARY KEY, cursor INTEGER NOT NULL, project_id TEXT NOT NULL, checkout_id TEXT NOT NULL, access TEXT NOT NULL, json TEXT NOT NULL);
    CREATE TABLE conversation_runs (position INTEGER PRIMARY KEY AUTOINCREMENT, conversation_id TEXT NOT NULL, id TEXT NOT NULL, state TEXT NOT NULL, json TEXT NOT NULL);
    CREATE TABLE events (cursor INTEGER PRIMARY KEY AUTOINCREMENT, id TEXT NOT NULL UNIQUE, conversation_id TEXT NOT NULL, json TEXT NOT NULL);
  `);
  execDb.prepare("INSERT INTO conversation_heads VALUES (?, ?, ?, ?, ?, ?)").run(
    "conv-1",
    1,
    oldId,
    `registration:${oldId}`,
    "write",
    JSON.stringify({ id: "conv-1", workspace: { projectId: oldId, checkoutId: `registration:${oldId}` } })
  );
  execDb.prepare("INSERT INTO conversation_runs (conversation_id, id, state, json) VALUES (?, ?, ?, ?)").run(
    "conv-1",
    "run-1",
    "completed",
    JSON.stringify({ id: "run-1", conversationId: "conv-1", workspaceId: oldId })
  );
  execDb.prepare("INSERT INTO events (id, conversation_id, json) VALUES (?, ?, ?)").run(
    "ev-1",
    "conv-1",
    JSON.stringify({ type: "conversation.created", workspace: { projectId: oldId, checkoutId: `registration:${oldId}` } })
  );
  execDb.close();

  // 2b. bot-routines.sqlite
  const routinesDb = new DatabaseSync(join(dir, "bot-routines.sqlite"));
  routinesDb.exec(`
    CREATE TABLE routines (id TEXT PRIMARY KEY, bot_id TEXT NOT NULL, created_at TEXT NOT NULL, data TEXT NOT NULL);
    CREATE TABLE routine_runs (id TEXT PRIMARY KEY, routine_id TEXT NOT NULL, bot_id TEXT NOT NULL, status TEXT NOT NULL, created_at TEXT NOT NULL, data TEXT NOT NULL);
  `);
  routinesDb.prepare("INSERT INTO routines VALUES (?, ?, ?, ?)").run(
    "routine-1",
    "nora",
    "2026-12-01T00:00:00Z",
    JSON.stringify({ id: "routine-1", workspaceId: oldId })
  );
  routinesDb.prepare("INSERT INTO routine_runs VALUES (?, ?, ?, ?, ?, ?)").run(
    "rr-1",
    "routine-1",
    "nora",
    "completed",
    "2026-12-01T00:00:00Z",
    JSON.stringify({ id: "rr-1", routineId: "routine-1", workspaceId: oldId })
  );
  routinesDb.close();

  // 3. bot-memory.sqlite
  const memDb = new DatabaseSync(join(dir, "bot-memory.sqlite"));
  memDb.exec("CREATE TABLE bot_memories (id TEXT PRIMARY KEY, bot_id TEXT NOT NULL, workspace_id TEXT, text TEXT NOT NULL);");
  memDb.prepare("INSERT INTO bot_memories VALUES (?, ?, ?, ?)").run("m1", "nora", oldId, "Remember this");
  memDb.close();

  // 4. apps.sqlite
  const appsDb = new DatabaseSync(join(dir, "apps.sqlite"));
  appsDb.exec("CREATE TABLE apps (id TEXT PRIMARY KEY, updated_at TEXT NOT NULL, summary TEXT NOT NULL, data TEXT NOT NULL);");
  appsDb.prepare("INSERT INTO apps VALUES (?, ?, ?, ?)").run(
    "app-1",
    "2026-12-01T00:00:00Z",
    JSON.stringify({ id: "app-1", workspaceId: oldId }),
    JSON.stringify({ id: "app-1", workspaceId: oldId })
  );
  appsDb.close();

  // 5. secrets.json & connectors.json
  await writeFile(join(dir, "secrets.json"), JSON.stringify({
    version: 1,
    secrets: [{ name: "API_KEY", projectId: oldId }]
  }), "utf8");
  await writeFile(join(dir, "connectors.json"), JSON.stringify({
    version: 1,
    connectors: [{ id: "c1", access: { mode: "selected", workspaceIds: [oldId] } }]
  }), "utf8");

  // 6. AppSettings
  let settings: AppSettings = {
    ...DEFAULT_APP_SETTINGS,
    personalization: {
      defaultRole: null,
      workspaceRoles: { [oldId]: { id: "developer" } }
    },
    obsidian: {
      enabled: true,
      vaults: [{ id: "v1", name: "Main", path: "/tmp/vault" }],
      defaultVaultId: "v1",
      workspaceBindings: {
        [oldId]: { vaultId: "v1", folder: "Projects/nora", pinnedNotes: [] }
      },
      promptedWorkspaceIds: [oldId]
    }
  };

  const result = await migrateLegacyWorkspaceIds({
    stateDirectory: dir,
    updateSettings: async (change) => {
      settings = change(settings);
      return settings;
    }
  });

  assert.deepEqual(result.migrated, { [oldId]: shellId });

  // Verify native-workspaces.json
  const migratedIndex = JSON.parse(await readFile(join(dir, "native-workspaces.json"), "utf8"));
  assert.equal(migratedIndex.workspaces.length, 2);
  const migratedWs = migratedIndex.workspaces[1];
  assert.equal(migratedWs.id, shellId);
  assert.equal("shellProjectId" in migratedWs, false);
  assert.equal(migratedWs.workspace.projectId, shellId);
  assert.equal(migratedWs.workspace.checkoutId, `registration:${shellId}`);
  assert.equal(migratedWs.checkouts[0].projectId, shellId);
  assert.equal(migratedWs.checkouts[0].checkoutId, `registration:${shellId}:/tmp/nora-wt`);

  // Verify execution.sqlite
  const execCheck = new DatabaseSync(join(dir, "execution.sqlite"));
  const head = execCheck.prepare("SELECT project_id, checkout_id, json FROM conversation_heads WHERE id = 'conv-1'").get() as {
    project_id: string;
    checkout_id: string;
    json: string;
  };
  assert.equal(head.project_id, shellId);
  assert.equal(head.checkout_id, `registration:${shellId}`);
  assert.equal(JSON.parse(head.json).workspace.projectId, shellId);
  const runRow = execCheck.prepare("SELECT json FROM conversation_runs WHERE id = 'run-1'").get() as { json: string };
  assert.equal(JSON.parse(runRow.json).workspaceId, shellId);
  const eventRow = execCheck.prepare("SELECT json FROM events WHERE id = 'ev-1'").get() as { json: string };
  assert.equal(JSON.parse(eventRow.json).workspace.projectId, shellId);
  execCheck.close();

  // Verify bot-routines.sqlite (both routines and routine_runs)
  const routinesCheck = new DatabaseSync(join(dir, "bot-routines.sqlite"));
  const routineRow = routinesCheck.prepare("SELECT data FROM routines WHERE id = 'routine-1'").get() as { data: string };
  assert.equal(JSON.parse(routineRow.data).workspaceId, shellId);
  const routineRunRow = routinesCheck.prepare("SELECT data FROM routine_runs WHERE id = 'rr-1'").get() as { data: string };
  assert.equal(JSON.parse(routineRunRow.data).workspaceId, shellId);
  routinesCheck.close();

  // Verify bot-memory.sqlite
  const memCheck = new DatabaseSync(join(dir, "bot-memory.sqlite"));
  const memRow = memCheck.prepare("SELECT workspace_id FROM bot_memories WHERE id = 'm1'").get() as { workspace_id: string };
  assert.equal(memRow.workspace_id, shellId);
  memCheck.close();

  // Verify apps.sqlite
  const appsCheck = new DatabaseSync(join(dir, "apps.sqlite"));
  const appRow = appsCheck.prepare("SELECT summary, data FROM apps WHERE id = 'app-1'").get() as { summary: string; data: string };
  assert.equal(JSON.parse(appRow.summary).workspaceId, shellId);
  assert.equal(JSON.parse(appRow.data).workspaceId, shellId);
  appsCheck.close();

  // Verify JSON stores
  const secretsJson = JSON.parse(await readFile(join(dir, "secrets.json"), "utf8"));
  assert.equal(secretsJson.secrets[0].projectId, shellId);
  const connectorsJson = JSON.parse(await readFile(join(dir, "connectors.json"), "utf8"));
  assert.deepEqual(connectorsJson.connectors[0].access.workspaceIds, [shellId]);

  // Verify AppSettings
  assert.deepEqual(settings.personalization.workspaceRoles[shellId], { id: "developer" });
  assert.equal(settings.personalization.workspaceRoles[oldId], undefined);
  assert.equal(settings.obsidian.workspaceBindings[shellId]?.folder, "Projects/nora");
  assert.deepEqual(settings.obsidian.promptedWorkspaceIds, [shellId]);

  // Second run is a clean no-op
  const secondRun = await migrateLegacyWorkspaceIds({ stateDirectory: dir });
  assert.deepEqual(secondRun.migrated, {});
});

test("migrateLegacyWorkspaceIds repairs fresh-install personal:local entries when resolvePersonalId is provided", async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "nora-ws-migrate-personal-"));
  t.after(() => rm(dir, { recursive: true, force: true }));

  const unifiedPersonalId = "personal-ee47359d";
  const personalPath = "/tmp/nora/Personal";

  await writeFile(join(dir, "native-workspaces.json"), JSON.stringify({
    version: 1,
    workspaces: [
      {
        id: "personal:local",
        name: "Personal",
        kind: "personal",
        workspace: {
          projectId: "personal:local",
          environmentId: "local",
          checkoutId: "registration:personal:local",
          path: personalPath,
          branch: "",
          access: "write",
          versionControl: "none"
        }
      }
    ]
  }), "utf8");

  let settings: AppSettings = {
    ...DEFAULT_APP_SETTINGS,
    personalization: {
      defaultRole: { id: "developer" },
      workspaceRoles: { "personal:local": { id: "developer" } }
    }
  };

  const result = await migrateLegacyWorkspaceIds({
    stateDirectory: dir,
    resolvePersonalId: (canonicalPath) => (canonicalPath === personalPath ? unifiedPersonalId : "unexpected"),
    updateSettings: async (change) => {
      settings = change(settings);
      return settings;
    }
  });

  assert.deepEqual(result.migrated, { "personal:local": unifiedPersonalId });
  const migratedIndex = JSON.parse(await readFile(join(dir, "native-workspaces.json"), "utf8"));
  assert.equal(migratedIndex.workspaces.length, 1);
  assert.equal(migratedIndex.workspaces[0].id, unifiedPersonalId);
  assert.equal(migratedIndex.workspaces[0].kind, "personal");
  assert.equal(migratedIndex.workspaces[0].workspace.projectId, unifiedPersonalId);
  assert.equal(migratedIndex.workspaces[0].workspace.checkoutId, `registration:${unifiedPersonalId}`);
  assert.deepEqual(settings.personalization.workspaceRoles[unifiedPersonalId], { id: "developer" });
  assert.equal(settings.personalization.workspaceRoles["personal:local"], undefined);

  const secondRun = await migrateLegacyWorkspaceIds({
    stateDirectory: dir,
    resolvePersonalId: () => unifiedPersonalId
  });
  assert.deepEqual(secondRun.migrated, {});
});
