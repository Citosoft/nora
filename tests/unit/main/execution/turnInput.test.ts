import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import sharp from "sharp";
import { createTurnAttachmentReader, saveComposerAttachment } from "@main/helpers/composerAttachments";
import { buildProviderTurnInput, encodedImages, noNativeImages } from "@main/execution/turnInput";
import { codexLocalImage } from "@main/providers/codex/userInput";
import type { ThreadReference } from "@shared/types/conversation/references.types";

async function withAttachments(run: (root: string) => Promise<void>): Promise<void> {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "nora-turn-input-test-"));
  try { await run(root); } finally { await fs.rm(root, { recursive: true, force: true }); }
}

const reference: ThreadReference = { id: "ref", conversationId: "chat", environmentId: "env", title: "Earlier chat",
  indexPath: "/references/chat/index.md", capturedAt: "2026-12-01T00:00:00.000Z", cursor: 3 };

test("images go in natively, re-encoded within model limits, while other files and references stay paths", async () => withAttachments(async (root) => {
  const reader = createTurnAttachmentReader(root);
  const data = await sharp({ create: { width: 3000, height: 1500, channels: 3, background: "blue" } }).png().toBuffer();
  const image = await saveComposerAttachment({ name: "screen.png", mimeType: "image/png", data }, root);
  const notes = await saveComposerAttachment({ name: 'odd "notes".txt', mimeType: "text/plain", data: Buffer.from("hi") }, root);
  const input = await buildProviderTurnInput("  Check these  ", { attachments: [image, notes], threadReferences: [reference] }, reader, encodedImages(reader));
  assert.equal(input.images.length, 1);
  assert.equal(input.images[0].mimeType, "image/webp");
  const metadata = await sharp(Buffer.from(input.images[0].data, "base64")).metadata();
  assert.equal(metadata.width, 1568);
  assert.match(input.text, /^  Check these  \n\nAttached files/);
  // Paths are listed as resolved after the ownership check.
  assert.ok(input.text.includes(JSON.stringify(notes.name)) && input.text.includes(JSON.stringify(await fs.realpath(notes.path))));
  assert.ok(!input.text.includes("screen.png"), "a natively sent image is not also listed as a path");
  assert.ok(input.text.includes(JSON.stringify(reference.indexPath)));
}));

test("runtimes without image input read images by path, and an attachment-only message has no stray text", async () => withAttachments(async (root) => {
  const reader = createTurnAttachmentReader(root);
  const data = await sharp({ create: { width: 10, height: 10, channels: 3, background: "red" } }).png().toBuffer();
  const image = await saveComposerAttachment({ name: "a.png", mimeType: "image/png", data }, root);
  const pathOnly = await buildProviderTurnInput("", { attachments: [image] }, reader, noNativeImages);
  assert.deepEqual(pathOnly.images, []);
  assert.ok(pathOnly.text.startsWith("Attached files") && pathOnly.text.includes(JSON.stringify(await fs.realpath(image.path))));
  const codex = await buildProviderTurnInput("", { attachments: [image] }, reader, codexLocalImage);
  assert.deepEqual(codex, { text: "", images: [{ type: "localImage", path: await fs.realpath(image.path) }] });
}));

test("files outside Nora's attachment folder are never read, only reported unavailable", async () => withAttachments(async (root) => {
  const reader = createTurnAttachmentReader(root);
  const outside = path.join(root, "secret.png");
  await fs.writeFile(outside, await sharp({ create: { width: 4, height: 4, channels: 3, background: "red" } }).png().toBuffer());
  const input = await buildProviderTurnInput("Look", { attachments: [{ id: "x", name: "secret.png", path: outside, mimeType: "image/png", size: 1 }] },
    reader, encodedImages(reader));
  assert.deepEqual(input.images, []);
  assert.ok(input.text.includes('"secret.png" (image/png): no longer available'));
  assert.ok(!input.text.includes(outside));
}));
