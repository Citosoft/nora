import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { RequestError } from "@agentclientprotocol/sdk";
import { AcpTerminalBuffer, AcpTerminalManager } from "@main/providers/acp/terminals";

test("AcpTerminalBuffer truncates from start on UTF-8 character boundaries", () => {
  const buf = new AcpTerminalBuffer(6);
  buf.append("ab");
  assert.deepEqual(buf.read(), { output: "ab", truncated: false });

  // Append multi-byte UTF-8: "é" is 2 bytes, "😀" is 4 bytes -> "ab" + "é" + "😀" = 8 bytes.
  // Retaining last 6 bytes lands cleanly on "é😀" (2 + 4 = 6 bytes).
  buf.append("é😀");
  assert.deepEqual(buf.read(), { output: "é😀", truncated: true });

  // Limit of 5 bytes over "é😀" (6 bytes) would cut inside "é", so it advances to "😀" (4 bytes).
  const tight = new AcpTerminalBuffer(5);
  tight.append("é😀");
  assert.deepEqual(tight.read(), { output: "😀", truncated: true });
});

test("AcpTerminalManager runs commands, enforces byte limits, kills, releases and cleans up", async (t) => {
  const root = mkdtempSync(join(tmpdir(), "nora-acp-term-"));
  const outside = mkdtempSync(join(tmpdir(), "nora-acp-term-out-"));
  t.after(() => {
    rmSync(root, { recursive: true, force: true });
    rmSync(outside, { recursive: true, force: true });
  });

  const manager = new AcpTerminalManager({ killGraceMs: 100 });
  t.after(() => manager.releaseAll());

  // Rejects cwd outside workspace root.
  await assert.rejects(
    () => manager.create(root, { sessionId: "s1", command: process.execPath, args: ["-e", "console.log('hi')"], cwd: outside }),
    RequestError
  );

  // Runs command, captures truncated output, waits for exit, and retains output after release.
  const { terminalId } = await manager.create(root, {
    sessionId: "s1",
    command: process.execPath,
    args: ["-e", "process.stdout.write('0123456789')"],
    outputByteLimit: 5
  });
  const exit = await manager.waitForExit({ sessionId: "s1", terminalId }, new AbortController().signal);
  assert.equal(exit.exitCode, 0);

  const out = manager.output({ sessionId: "s1", terminalId });
  assert.equal(out.output, "56789");
  assert.equal(out.truncated, true);
  assert.equal(out.exitStatus?.exitCode, 0);

  manager.release({ sessionId: "s1", terminalId });
  assert.equal(manager.readOutput("s1", terminalId), "56789");
  assert.throws(() => manager.output({ sessionId: "s1", terminalId }), RequestError);

  // Kill terminates a long-running command without releasing it.
  const sleeper = await manager.create(root, {
    sessionId: "s1",
    command: process.execPath,
    args: ["-e", "setTimeout(() => {}, 30000)"]
  });
  manager.kill({ sessionId: "s1", terminalId: sleeper.terminalId });
  const killedExit = await manager.waitForExit({ sessionId: "s1", terminalId: sleeper.terminalId }, new AbortController().signal);
  assert.ok(killedExit.signal !== null || killedExit.exitCode !== null);

  // releaseSession removes all session terminals and cached outputs.
  manager.releaseSession("s1");
  assert.equal(manager.readOutput("s1", terminalId), null);
  assert.throws(() => manager.output({ sessionId: "s1", terminalId: sleeper.terminalId }), RequestError);
});
