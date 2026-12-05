import assert from "node:assert/strict";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import type { TestContext } from "node:test";
import { deleteBotKnowledge, importBotKnowledge, listBotKnowledge, readBotKnowledge, searchBotKnowledge } from "@main/bots/home/knowledge";
import { extractPdfText } from "@main/bots/home/pdfExtract";
import { encodedTextPdf } from "./pdfFixture";

function tempDir(t: TestContext): string {
  const dir = mkdtempSync(join(tmpdir(), "nora-knowledge-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

test("PDF text comes out of encoded content streams", async () => {
  const text = await extractPdfText(encodedTextPdf(["Deploy freezes start on Friday.", "Buddies pair for two weeks."]));
  assert.match(text, /Deploy freezes start on Friday\./);
  assert.match(text, /Buddies pair for two weeks\./);
  await assert.rejects(extractPdfText(Buffer.from("not a pdf")), /valid PDF/);
});

test("knowledge files import, list, read, search and delete", async (t) => {
  const home = tempDir(t);
  const notes = await importBotKnowledge(home, "runbook.md", Buffer.from("# Runbook\n\nRestart the queue worker when the backlog alerts.\n\nPage on-call after two retries."));
  assert.deepEqual([notes.mimeKind, notes.preview.startsWith("# Runbook")], ["markdown", true]);
  const pdf = await importBotKnowledge(home, "policy.pdf", encodedTextPdf(["Expenses over 500 need approval."]));
  assert.equal(pdf.mimeKind, "pdf");
  assert.match(pdf.preview, /Expenses over 500 need approval/);

  assert.deepEqual((await listBotKnowledge(home)).map((file) => file.fileName), ["policy.pdf", "runbook.md"]);
  assert.match(await readBotKnowledge(home, "policy.pdf") ?? "", /need approval/);
  const hits = await searchBotKnowledge(home, "backlog queue", 5);
  assert.equal(hits[0]?.source, "knowledge/runbook.md");
  assert.match(hits[0]?.text ?? "", /Restart the queue worker/);

  assert.equal(await deleteBotKnowledge(home, "policy.pdf"), true);
  assert.equal(existsSync(join(home, "knowledge", ".extracted", "policy.pdf.txt")), false, "the extracted text cache goes with the file");
  assert.equal(await readBotKnowledge(home, "policy.pdf"), null);
});

test("unsupported, empty and unsafe knowledge files are refused", async (t) => {
  const home = tempDir(t);
  await assert.rejects(importBotKnowledge(home, "photo.png", Buffer.from("x")), /Unsupported knowledge file type/);
  await assert.rejects(importBotKnowledge(home, "empty.md", Buffer.alloc(0)), /empty/);
  await assert.rejects(importBotKnowledge(home, "../escape.md", Buffer.from("x")));
});
