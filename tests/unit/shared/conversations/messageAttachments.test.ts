import assert from "node:assert/strict";
import test from "node:test";
import { describeMessage, hasMessageContent, pickMessageAttachments } from "@shared/conversations/messageAttachments";
import type { ComposerAttachment } from "@shared/types/agentInput.types";

const file: ComposerAttachment = { id: "f", name: "plan.pdf", path: "/saved/plan.pdf", mimeType: "application/pdf", size: 4 };

test("a message is described by its words, or by its attachments when it has none", () => {
  assert.equal(describeMessage("  Ship it ", { attachments: [file] }), "Ship it");
  assert.equal(describeMessage("", { attachments: [file] }), "Attached plan.pdf");
  assert.equal(describeMessage(" ", {}), "");
});

test("only a message with words or attachments has content, and empty attachment lists are dropped", () => {
  assert.equal(hasMessageContent({ instruction: " " }), false);
  assert.equal(hasMessageContent({ instruction: "", attachments: [file] }), true);
  assert.deepEqual(pickMessageAttachments({ attachments: [], threadReferences: [] }), {});
  assert.deepEqual(pickMessageAttachments({ attachments: [file] }), { attachments: [file] });
});
