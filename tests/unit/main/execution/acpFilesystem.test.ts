import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { RequestError } from "@agentclientprotocol/sdk";
import { handleAcpReadTextFile, handleAcpWriteTextFile, sliceFileLines } from "@main/providers/acp/filesystem";

test("sliceFileLines slices by 1-based line and limit", () => {
  const sample = "one\ntwo\nthree\nfour\nfive";
  assert.equal(sliceFileLines(sample), sample);
  assert.equal(sliceFileLines(sample, 2, 2), "two\nthree");
  assert.equal(sliceFileLines(sample, 4, null), "four\nfive");
  assert.equal(sliceFileLines(sample, null, 2), "one\ntwo");
});

test("handleAcpReadTextFile reads contained files and blocks escapes", async (t) => {
  const root = mkdtempSync(join(tmpdir(), "nora-acp-fs-root-"));
  const outside = mkdtempSync(join(tmpdir(), "nora-acp-fs-out-"));
  t.after(() => {
    rmSync(root, { recursive: true, force: true });
    rmSync(outside, { recursive: true, force: true });
  });

  const insideFile = join(root, "hello.txt");
  const outsideFile = join(outside, "secret.txt");
  writeFileSync(insideFile, "line1\nline2\nline3\n", "utf8");
  writeFileSync(outsideFile, "top-secret", "utf8");
  const escapingLink = join(root, "escape-link.txt");
  symlinkSync(outsideFile, escapingLink);

  const access = { workspaceRoot: root, readOnly: true };

  // Contained read with line/limit works even when readOnly is true.
  const full = await handleAcpReadTextFile(access, { sessionId: "s1", path: insideFile });
  assert.equal(full.content, "line1\nline2\nline3\n");
  const sliced = await handleAcpReadTextFile(access, { sessionId: "s1", path: insideFile, line: 2, limit: 1 });
  assert.equal(sliced.content, "line2");

  // Relative path rejected.
  await assert.rejects(() => handleAcpReadTextFile(access, { sessionId: "s1", path: "hello.txt" }), RequestError);
  // Traversal with .. rejected.
  await assert.rejects(() => handleAcpReadTextFile(access, { sessionId: "s1", path: join(root, "..", "etc", "passwd") }), RequestError);
  // Direct outside path rejected.
  await assert.rejects(() => handleAcpReadTextFile(access, { sessionId: "s1", path: outsideFile }), RequestError);
  // Symlink escaping workspace rejected.
  await assert.rejects(() => handleAcpReadTextFile(access, { sessionId: "s1", path: escapingLink }), RequestError);
  // Missing file inside workspace returns resourceNotFound (-32002).
  await assert.rejects(
    () => handleAcpReadTextFile(access, { sessionId: "s1", path: join(root, "missing.txt") }),
    (error: unknown) => error instanceof RequestError && error.code === -32002
  );
});

test("handleAcpWriteTextFile enforces read-only mode and workspace containment", async (t) => {
  const root = mkdtempSync(join(tmpdir(), "nora-acp-fs-wroot-"));
  const outside = mkdtempSync(join(tmpdir(), "nora-acp-fs-wout-"));
  t.after(() => {
    rmSync(root, { recursive: true, force: true });
    rmSync(outside, { recursive: true, force: true });
  });

  const outsideFile = join(outside, "target.txt");
  writeFileSync(outsideFile, "original", "utf8");
  const escapingFileLink = join(root, "link.txt");
  symlinkSync(outsideFile, escapingFileLink);
  const escapingDirLink = join(root, "dir-link");
  symlinkSync(outside, escapingDirLink);

  // Read-only workspace MUST reject writes.
  await assert.rejects(
    () => handleAcpWriteTextFile({ workspaceRoot: root, readOnly: true }, { sessionId: "s1", path: join(root, "a.txt"), content: "nope" }),
    RequestError
  );

  const writable = { workspaceRoot: root, readOnly: false };

  // Contained nested write succeeds.
  const nested = join(root, "sub", "dir", "created.txt");
  await handleAcpWriteTextFile(writable, { sessionId: "s1", path: nested, content: "created!" });
  assert.equal(readFileSync(nested, "utf8"), "created!");

  // Escapes via .., direct outside path, symlink file, and symlink dir all rejected.
  await assert.rejects(() => handleAcpWriteTextFile(writable, { sessionId: "s1", path: outsideFile, content: "bad" }), RequestError);
  await assert.rejects(() => handleAcpWriteTextFile(writable, { sessionId: "s1", path: join(root, "..", "escape.txt"), content: "bad" }), RequestError);
  await assert.rejects(() => handleAcpWriteTextFile(writable, { sessionId: "s1", path: escapingFileLink, content: "bad" }), RequestError);
  await assert.rejects(() => handleAcpWriteTextFile(writable, { sessionId: "s1", path: join(escapingDirLink, "new.txt"), content: "bad" }), RequestError);
  assert.equal(readFileSync(outsideFile, "utf8"), "original");
});

test("ACP filesystem handlers allow contained access inside additionalDirectories while blocking escapes", async (t) => {
  const root = mkdtempSync(join(tmpdir(), "nora-acp-fs-primary-"));
  const extra = mkdtempSync(join(tmpdir(), "nora-acp-fs-extra-"));
  const outside = mkdtempSync(join(tmpdir(), "nora-acp-fs-outside-"));
  t.after(() => {
    rmSync(root, { recursive: true, force: true });
    rmSync(extra, { recursive: true, force: true });
    rmSync(outside, { recursive: true, force: true });
  });

  const extraFile = join(extra, "shared.txt");
  const outsideFile = join(outside, "nope.txt");
  writeFileSync(extraFile, "from-extra", "utf8");
  writeFileSync(outsideFile, "secret", "utf8");
  const extraEscapeLink = join(extra, "escape.txt");
  symlinkSync(outsideFile, extraEscapeLink);

  const access = {
    workspaceRoot: root,
    additionalDirectories: [extra, join(tmpdir(), "non-existent-nora-dir-12345")],
    readOnly: false
  };

  // Reading and writing inside the additional directory succeeds.
  const readRes = await handleAcpReadTextFile(access, { sessionId: "s1", path: extraFile });
  assert.equal(readRes.content, "from-extra");

  const extraWrite = join(extra, "nested", "out.txt");
  await handleAcpWriteTextFile(access, { sessionId: "s1", path: extraWrite, content: "written-in-extra" });
  assert.equal(readFileSync(extraWrite, "utf8"), "written-in-extra");

  // Escapes from the additional directory or reads outside all roots remain blocked.
  await assert.rejects(() => handleAcpReadTextFile(access, { sessionId: "s1", path: outsideFile }), RequestError);
  await assert.rejects(() => handleAcpReadTextFile(access, { sessionId: "s1", path: extraEscapeLink }), RequestError);
  await assert.rejects(() => handleAcpWriteTextFile(access, { sessionId: "s1", path: extraEscapeLink, content: "bad" }), RequestError);

  // Read-only mode still blocks writes inside additionalDirectories.
  await assert.rejects(
    () => handleAcpWriteTextFile({ ...access, readOnly: true }, { sessionId: "s1", path: extraFile, content: "blocked" }),
    RequestError
  );
});
