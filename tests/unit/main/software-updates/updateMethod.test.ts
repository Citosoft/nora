import assert from "node:assert/strict";
import test from "node:test";
import { describeUpdateOutput, runUpdateCommand } from "@main/software-updates/runUpdate";
import { AGENT_DEFINITIONS } from "@main/agentCatalog";
import { createReleasePageReader } from "@main/software-updates/releasePage";
import { createNpmLatestVersionReader } from "@main/software-updates/npmRegistry";
import { resolveUpdateMethod } from "@main/software-updates/updateMethod";
import type { UpdateMethodHost } from "@main/types/software-updates/service.types";

const claude = { id: "claude", label: "Claude Code", npmPackage: "@anthropic-ai/claude-code", selfUpdate: ["update"], releases: null, installer: null };
const cline = { id: "cline", label: "Cline", npmPackage: "cline", selfUpdate: null, releases: null, installer: null };
const host = (change: Partial<UpdateMethodHost> = {}, links: Record<string, string> = {}): UpdateMethodHost => ({ platform: "linux", realPath: async (path) => links[path] ?? path,
  exists: async () => true, canWrite: async () => true, isManaged: () => false, ...change });

test("a provider is updated the way it was installed", async () => {
  const nvm = "/home/me/.nvm/versions/node/v24.13.0";
  assert.deepEqual(await resolveUpdateMethod(claude, `${nvm}/bin/claude`, host({}, { [`${nvm}/bin/claude`]: `${nvm}/lib/node_modules/@anthropic-ai/claude-code/bin/claude.exe` })),
    { kind: "command", command: { executable: `${nvm}/bin/npm`, args: ["install", "--global", "--prefix", nvm, "@anthropic-ai/claude-code@latest"], binDirectory: `${nvm}/bin` } });
  assert.deepEqual(await resolveUpdateMethod(claude, "/home/me/.local/bin/claude", host({}, { "/home/me/.local/bin/claude": "/home/me/.local/share/claude/versions/2.1.333" })),
    { kind: "command", command: { executable: "/home/me/.local/bin/claude", args: ["update"], binDirectory: null } });
  assert.deepEqual(await resolveUpdateMethod(claude, "/opt/homebrew/bin/claude", host({ platform: "darwin" }, { "/opt/homebrew/bin/claude": "/opt/homebrew/Caskroom/claude-code/2.1.0/claude" })),
    { kind: "command", command: { executable: "/opt/homebrew/bin/brew", args: ["upgrade", "--cask", "claude-code"], binDirectory: "/opt/homebrew/bin" } });
  const windows = await resolveUpdateMethod(cline, "C:\\Users\\me\\AppData\\Roaming\\npm\\cline.cmd", host({ platform: "win32", exists: async (path) => !path.endsWith("npm.cmd") }));
  assert.ok(windows.kind === "command");
  assert.deepEqual([windows.command.executable, windows.command.args.at(3)], ["npm.cmd", "C:\\Users\\me\\AppData\\Roaming\\npm"]);
  assert.deepEqual(await resolveUpdateMethod(claude, "/state/models/claude", host({ isManaged: () => true })), { kind: "with-nora" });
});

test("a provider Nora cannot update says why", async () => {
  const shared = await resolveUpdateMethod(claude, "/usr/local/bin/claude", host({ canWrite: async () => false }, { "/usr/local/bin/claude": "/usr/local/lib/node_modules/@anthropic-ai/claude-code/cli.js" }));
  assert.ok(shared.kind === "manual");
  assert.match(shared.reason, /every user .*\/usr\/local\/lib\/node_modules/);
  assert.equal((await resolveUpdateMethod(cline, "/opt/cline/cline", host())).kind, "manual");
  // Another package's folder says nothing about this one.
  assert.equal((await resolveUpdateMethod(cline, "/x/cline", host({}, { "/x/cline": "/x/lib/node_modules/other/cline.js" }))).kind, "manual");
});

test("an updater's failure is told in its own words", { skip: process.platform === "win32" }, async () => {
  assert.equal(describeUpdateOutput("npm error code EACCES\n\u001b[31mnpm error syscall mkdir\u001b[0m\nnpm error see log"), "npm error syscall mkdir");
  assert.equal(describeUpdateOutput("Checking\nNo network\n"), "No network");
  assert.equal(describeUpdateOutput(" \n"), null);
  const run = (script: string, timeoutMs?: number) => runUpdateCommand({ executable: process.execPath, args: ["-e", script], binDirectory: "/first" }, timeoutMs);
  await run("if (!process.env.PATH.startsWith('/first:')) process.exit(1)");
  await assert.rejects(run("console.error('Error: disk full'); process.exit(3)"), /^Error: disk full$/);
  await assert.rejects(run("setTimeout(() => {}, 60000)", 200), /took too long/);
  await assert.rejects(runUpdateCommand({ executable: "/nowhere/updater", args: [], binDirectory: null }), /could not be started/);
});

test("the registry reader encodes scoped names and treats every failure as unknown", async () => {
  const urls: string[] = [];
  const read = createNpmLatestVersionReader(async (url) => { urls.push(url); return { ok: true, json: async () => ({ version: "2.1.0" }) }; });
  assert.equal(await read("@openai/codex"), "2.1.0");
  assert.deepEqual(urls, ["https://registry.npmjs.org/@openai%2Fcodex/latest"]);
  assert.equal(await createNpmLatestVersionReader(async () => ({ ok: false, json: async () => ({}) }))("x"), null);
  assert.equal(await createNpmLatestVersionReader(async () => ({ ok: true, json: async () => ({}) }))("x"), null);
  assert.equal(await createNpmLatestVersionReader(async () => { throw new Error("offline"); })("x"), null);
});

test("a provider whose own updater cannot be relied on is updated by its official installer, but only where that installs", async () => {
  const cursor = AGENT_DEFINITIONS.find(({ id }) => id === "cursor");
  assert.ok(cursor?.installer);
  const executable = "/home/me/.local/bin/cursor-agent";
  const links = { [executable]: "/home/me/.local/share/cursor-agent/versions/2026.02.27-e7d2ef6/cursor-agent" };
  assert.deepEqual(await resolveUpdateMethod(cursor, executable, host({}, links)),
    { kind: "command", command: { executable: "bash", args: ["-c", `set -o pipefail; ${cursor.installer.script}`], binDirectory: null } });
  const ownUpdater = { kind: "command", command: { executable, args: ["update"], binDirectory: null } };
  assert.deepEqual(await resolveUpdateMethod(cursor, executable, host()), ownUpdater);
  assert.deepEqual(await resolveUpdateMethod(cursor, executable, host({ platform: "win32", exists: async () => false }, links)), ownUpdater);
});

test("providers outside npm have their newest version read from where they publish it", async () => {
  const pages: Record<string, { address?: string; text?: string }> = {
    cursor: { text: 'echo "2020.01.01"\nDOWNLOAD_URL="https://downloads.cursor.com/lab/2026.12.29-c9d2c23/${OS}/${ARCH}/agent-cli-package.tar.gz"' },
    goose: { address: "https://github.com/aaif-goose/goose/releases/tag/v1.64.0" },
    antigravity: { text: '{\n  "version": "1.6.6",\n  "url": "https://example.com/1.0.0/cli.tar.gz"}' },
    grok: { text: "1.0.122\n" }, kimi: { text: "2.12.0\n" }
  };
  const found = await Promise.all(Object.entries(pages).map(async ([id, page]) => {
    const releases = AGENT_DEFINITIONS.find((entry) => entry.id === id)?.releases;
    assert.ok(releases, id);
    return createReleasePageReader(async () => ({ address: page.address ?? releases.url, text: async () => page.text ?? "", close: async () => {} }))(releases);
  }));
  assert.deepEqual(found, ["2026.12.29", "1.64.0", "1.6.6", "1.0.122", "2.12.0"]);
  const releases = { url: "https://example.com", pattern: /^(\d+\.\d+\.\d+)$/, from: "text" as const };
  assert.equal(await createReleasePageReader(async () => ({ address: "", text: async () => "<html>1.2.3</html>", close: async () => {} }))(releases), null);
  assert.equal(await createReleasePageReader(async () => null)(releases), null);
  assert.equal(await createReleasePageReader(async () => { throw new Error("offline"); })(releases), null);
});
