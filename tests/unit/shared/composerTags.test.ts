import assert from "node:assert/strict";
import test from "node:test";
import { findComposerTags, formatComposerTag, isComposerTagLink, parseComposerTag, plainComposerTags } from "@shared/conversations/composerTags";
import { messageLabel, promptTitle } from "@shared/conversations/messageAttachments";
import type { ComposerTag } from "@shared/types/conversation/composerTags.types";

const daryl: ComposerTag = { kind: "device", name: "daryl", deviceId: "daryl-server-00001" };
const opus: ComposerTag = { kind: "model", name: "Opus 5.6", providerKind: "claude", instanceId: "claude", modelId: "claude-opus-5-6[1m]" };

test("tags keep exact ids through Markdown, including awkward ones", () => {
  const awkward: ComposerTag = { ...opus, modelId: "vendor/model (beta)" };
  for (const tag of [daryl, opus, awkward]) assert.deepEqual(findComposerTags(`Use ${formatComposerTag(tag)}, please`).map((entry) => entry.tag), [tag]);
  assert.equal(formatComposerTag(daryl), "[@daryl](nora://device/daryl-server-00001)");
  assert.equal(findComposerTags(formatComposerTag({ ...daryl, name: "my [old] mac" }))[0].tag.name, "my old mac");
});

test("other links are not tags", () => {
  for (const [href, label] of [["https://example.com", "@daryl"], ["nora://device/a/b", "@daryl"], ["nora://device/", "@daryl"], ["nora://model/claude/claude", "@Opus"],
    ["nora://model/unknown/x/y", "@Opus"], ["nora://device/%E0%A4%A", "@daryl"], ["nora://device/a", "daryl"], ["nora://tasks/open?projectId=a&taskId=b", "@task"]]) {
    assert.equal(parseComposerTag(href, label), null, href);
  }
  assert.equal(isComposerTagLink("nora://device/a"), true);
  assert.equal(isComposerTagLink("javascript:alert(1)"), false);
});

test("titles and previews read as the message does on screen", () => {
  const text = `Start a thread on ${formatComposerTag(daryl)} using ${formatComposerTag(opus)}`;
  assert.equal(plainComposerTags(text), "Start a thread on @daryl using @Opus 5.6");
  assert.equal(messageLabel(text, {}), "Start a thread on @daryl using @Opus 5.6");
  assert.equal(promptTitle(` ${text} `), "Start a thread on @daryl using @Opus 5.6");
  assert.equal(plainComposerTags("[@x](https://example.com)"), "[@x](https://example.com)");
});
