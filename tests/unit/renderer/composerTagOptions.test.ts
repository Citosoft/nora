import assert from "node:assert/strict";
import test from "node:test";
import { composerTagOptions } from "@/components/app/logic/composerTagOptions";
import { adjacentComposerPill, isCompletedComposerMention, splitComposerContent } from "@/components/app/logic/composerContent";
import { activeComposerToken } from "@/components/app/logic/composerTokens";
import type { ModelCatalogState } from "@/components/app/types/modelPicker.types";
import type { RemoteRuntime } from "@shared/types/remote-access/remoteRuntimes.types";

const runtime: RemoteRuntime = { runtimeId: "daryl-server-00001", name: "daryl", environment: "server", sharesName: false, connection: { status: "online" }, version: "9.0.0", update: null,
  offers: { files: true, terminals: true, bots: true, routines: false, software: false }, canUninstall: true };
const claude = { kind: "claude" as const, instanceId: "claude", label: "Claude", reportsMcp: true };
const available = { status: "available", catalog: { models: [{ id: "claude-opus-5-6", name: "Opus 5.6" }] } } as unknown as ModelCatalogState;

test("devices come before models, with their state, and unready providers offer nothing", () => {
  const options = composerTagOptions([runtime, { ...runtime, runtimeId: "studio-mac-000001", name: "Studio", environment: "desktop", connection: { status: "offline", message: "Asleep" } }],
    [{ provider: claude, state: available }, { provider: { ...claude, instanceId: "work" }, state: { status: "idle" } }]);
  assert.deepEqual(options.map(({ tag, detail }) => [tag.kind, tag.name, detail]), [["device", "daryl", "Server"], ["device", "Studio", "Offline"], ["model", "Opus 5.6", "Claude"]]);
});

test("a picked tag is one pill, deleted whole, and does not reopen suggestions", () => {
  const [device, model] = composerTagOptions([runtime], [{ provider: claude, state: available }]);
  const value = `On ${device.insertText} using ${model.insertText} `;
  const parts = splitComposerContent(value, [{ id: "daryl", name: "daryl", icon: null }]);
  assert.deepEqual(parts.map((part) => part.kind), ["text", "tag", "text", "tag", "text"]);
  assert.equal(parts.map((part) => part.source).join(""), value);
  assert.deepEqual(adjacentComposerPill(value, 3 + device.insertText.length, -1), { start: 3, end: 3 + device.insertText.length });
  const short = "[@a](nora://device/b) x";
  const token = activeComposerToken(short, short.length, "@");
  assert.ok(token, "the @ inside the link looks like a new mention");
  assert.equal(isCompletedComposerMention(short, short.length, token.start, []), true);
});
