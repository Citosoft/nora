import {
  buildInspectRemotePathCommand,
  buildListRemoteDirectoriesCommand,
  buildSshBaseArgs,
  createRemoteSshHelpers,
  extractSshErrorMessage,
  formatSshDestination,
  normalizeRemoteShellPath,
  parseEffectiveSshConfigOutput,
  parseInspectRemotePathOutput,
  parseListRemoteDirectoriesOutput,
  renderRemoteShellPath
} from "@main/helpers/remoteSsh";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

test("renderRemoteShellPath safely renders home, tilde paths with spaces, and absolute paths", () => {
  assert.equal(normalizeRemoteShellPath("~"), "$HOME");
  assert.equal(normalizeRemoteShellPath("~/projects/app"), "$HOME/projects/app");
  assert.equal(renderRemoteShellPath(""), '"$HOME"');
  assert.equal(renderRemoteShellPath("~"), '"$HOME"');
  assert.equal(renderRemoteShellPath("~/"), '"$HOME"');
  assert.equal(renderRemoteShellPath("~/my projects/app"), '"$HOME"/\'my projects/app\'');
  assert.equal(renderRemoteShellPath("$HOME/.nora/projects/p1"), '"$HOME"/\'.nora/projects/p1\'');
  assert.equal(renderRemoteShellPath("/srv/my repo"), "'/srv/my repo'");
  assert.equal(renderRemoteShellPath("/srv/it's here"), "'/srv/it'\"'\"'s here'");
});

test("formatSshDestination prefers configured alias over raw hostname", () => {
  assert.equal(
    formatSshDestination({ host: "10.0.0.5", user: "dev", alias: "devbox" }),
    "dev@devbox"
  );
  assert.equal(
    formatSshDestination({ host: "10.0.0.5", user: "dev", alias: null }),
    "dev@10.0.0.5"
  );
  assert.equal(
    formatSshDestination({ host: "10.0.0.5", user: "", alias: "devbox" }),
    "devbox"
  );
});

test("buildSshBaseArgs includes port and control socket options when supplied", () => {
  const args = buildSshBaseArgs({
    port: 2222,
    connectTimeoutSeconds: 12,
    controlPath: "/tmp/nora-ctrl"
  });
  assert.deepEqual(args, [
    "-o",
    "BatchMode=yes",
    "-o",
    "StrictHostKeyChecking=accept-new",
    "-o",
    "ConnectTimeout=12",
    "-o",
    "ControlMaster=auto",
    "-o",
    "ControlPersist=60",
    "-o",
    "ControlPath=/tmp/nora-ctrl",
    "-p",
    "2222"
  ]);
});

test("parseEffectiveSshConfigOutput reads first hostname, user, and port", () => {
  const parsed = parseEffectiveSshConfigOutput(
    [
      "user alice",
      "hostname 10.20.30.40",
      "port 2200",
      "hostname ignored.example.com"
    ].join("\n")
  );
  assert.deepEqual(parsed, {
    hostname: "10.20.30.40",
    user: "alice",
    port: 2200
  });
});

test("extractSshErrorMessage prefers stderr without Command failed wrapper", () => {
  const error = Object.assign(
    new Error("Command failed: /usr/bin/ssh dev@box\nPermission denied (publickey)."),
    { stderr: "Permission denied (publickey).\n" }
  );
  assert.equal(
    extractSshErrorMessage(error, "Fallback"),
    "Permission denied (publickey)."
  );
});

test("inspect and list shell scripts execute cleanly under POSIX /bin/sh", { skip: process.platform === "win32" }, async () => {
  const fakeHome = await fs.mkdtemp(path.join(os.tmpdir(), "nora-remote-ssh-test-"));
  const projectsDir = path.join(fakeHome, "my projects");
  const gitRepoDir = path.join(projectsDir, "alpha repo");
  const plainDir = path.join(projectsDir, "notes");
  const hiddenDir = path.join(projectsDir, ".hidden-dir");
  const filePath = path.join(projectsDir, "README.md");

  try {
    await fs.mkdir(path.join(gitRepoDir, ".git"), { recursive: true });
    await fs.mkdir(plainDir, { recursive: true });
    await fs.mkdir(hiddenDir, { recursive: true });
    await fs.writeFile(filePath, "hello", "utf8");

    const env = { ...process.env, HOME: fakeHome };

    const blankInspect = await execFileAsync("/bin/sh", ["-c", buildInspectRemotePathCommand("")], { env });
    const parsedHome = parseInspectRemotePathOutput(blankInspect.stdout);
    assert.equal(parsedHome.state, "ok");
    assert.equal(parsedHome.homeDirectory, fakeHome);
    assert.equal(await fs.realpath(parsedHome.resolvedPath || ""), await fs.realpath(fakeHome));

    const tildeInspect = await execFileAsync("/bin/sh", ["-c", buildInspectRemotePathCommand("~/my projects/alpha repo")], { env });
    const parsedRepo = parseInspectRemotePathOutput(tildeInspect.stdout);
    assert.equal(parsedRepo.state, "ok");
    assert.equal(parsedRepo.isGitRepository, true);
    assert.equal(await fs.realpath(parsedRepo.resolvedPath || ""), await fs.realpath(gitRepoDir));

    const missingInspect = await execFileAsync("/bin/sh", ["-c", buildInspectRemotePathCommand("~/does-not-exist")], { env });
    assert.equal(parseInspectRemotePathOutput(missingInspect.stdout).state, "missing");

    const fileInspect = await execFileAsync("/bin/sh", ["-c", buildInspectRemotePathCommand("~/my projects/README.md")], { env });
    assert.equal(parseInspectRemotePathOutput(fileInspect.stdout).state, "not_directory");

    const listOutput = await execFileAsync("/bin/sh", ["-c", buildListRemoteDirectoriesCommand("~/my projects")], { env });
    const parsedList = parseListRemoteDirectoriesOutput(listOutput.stdout);
    assert.equal(parsedList.errorCode, null);
    assert.equal(await fs.realpath(parsedList.currentPath || ""), await fs.realpath(projectsDir));
    assert.equal(parsedList.isGitRepository, false);
    assert.deepEqual(
      parsedList.entries.sort((a, b) => a.name.localeCompare(b.name)),
      [
        { name: ".hidden-dir", isGitRepository: false },
        { name: "alpha repo", isGitRepository: true },
        { name: "notes", isGitRepository: false }
      ]
    );
  } finally {
    await fs.rm(fakeHome, { recursive: true, force: true });
  }
});

test("testSshConnection reports connected git folder, missing folder, and SSH auth failure cleanly", async () => {
  let mode: "ok" | "missing" | "auth-fail" = "ok";
  const helpers = createRemoteSshHelpers({
    execFileAsync: async (_file, args) => {
      if (args[0] === "-G") {
        return { stdout: "user alice\nhostname 10.0.0.5\nport 22\n", stderr: "" };
      }
      if (mode === "auth-fail") {
        const error = Object.assign(new Error("Command failed"), {
          stderr: "Permission denied (publickey)."
        });
        throw error;
      }
      if (mode === "missing") {
        return {
          stdout: "__NORA_HOME__\t/home/alice\n__NORA_STATE__\tmissing\n",
          stderr: ""
        };
      }
      return {
        stdout: "__NORA_HOME__\t/home/alice\n__NORA_STATE__\tok\n__NORA_PATH__\t/home/alice/dev/app\n__NORA_GIT__\t1\n",
        stderr: ""
      };
    },
    buildProcessEnv: (env) => env,
    findSshExecutable: async () => "/usr/bin/ssh",
    resolveRemotePayload: async (payload) => ({
      ...payload,
      host: "10.0.0.5",
      alias: "devbox"
    }),
    nowMs: (() => {
      let tick = 100;
      return () => (tick += 25);
    })()
  });

  const okResult = await helpers.testSshConnection({
    host: "10.0.0.5",
    alias: "devbox",
    remotePath: "~/dev/app"
  });
  assert.equal(okResult.ok, true);
  assert.equal(okResult.resolvedUser, "alice");
  assert.equal(okResult.resolvedPath, "/home/alice/dev/app");
  assert.equal(okResult.isGitRepository, true);
  assert.equal(okResult.error, null);

  mode = "missing";
  const missingResult = await helpers.testSshConnection({
    host: "10.0.0.5",
    alias: "devbox",
    remotePath: "/srv/missing"
  });
  assert.equal(missingResult.ok, false);
  assert.equal(missingResult.homeDirectory, "/home/alice");
  assert.equal(missingResult.pathExists, false);
  assert.match(missingResult.error || "", /does not exist/);

  mode = "auth-fail";
  const authResult = await helpers.testSshConnection({
    host: "10.0.0.5",
    alias: "devbox"
  });
  assert.equal(authResult.ok, false);
  assert.equal(authResult.error, "Permission denied (publickey).");
});

test("listRemoteDirectories resolves entries, parent path, and hidden flags", async () => {
  const helpers = createRemoteSshHelpers({
    execFileAsync: async (_file, args) => {
      if (args[0] === "-G") {
        return { stdout: "user alice\nhostname devbox.internal\nport 22\n", stderr: "" };
      }
      return {
        stdout: [
          "__NORA_HOME__\t/home/alice",
          "__NORA_CWD__\t/home/alice/dev",
          "__NORA_GIT__\t0",
          "__NORA_DIR__\t1\tweb-app",
          "__NORA_DIR__\t0\t.cache",
          "__NORA_DIR__\t0\tapi"
        ].join("\n"),
        stderr: ""
      };
    },
    buildProcessEnv: (env) => env,
    findSshExecutable: async () => "/usr/bin/ssh",
    resolveRemotePayload: async (payload) => payload
  });

  const result = await helpers.listRemoteDirectories({
    host: "devbox.internal",
    path: "~/dev"
  });

  assert.equal(result.currentPath, "/home/alice/dev");
  assert.equal(result.parentPath, "/home/alice");
  assert.equal(result.homeDirectory, "/home/alice");
  assert.equal(result.isGitRepository, false);
  assert.deepEqual(result.entries, [
    { name: ".cache", path: "/home/alice/dev/.cache", isGitRepository: false, isHidden: true },
    { name: "api", path: "/home/alice/dev/api", isGitRepository: false, isHidden: false },
    { name: "web-app", path: "/home/alice/dev/web-app", isGitRepository: true, isHidden: false }
  ]);
});
