import { createProviderUpdateEntries, readUpdateNotices, selectDismissedNotices, setProviderUpdateStatus } from "@/components/app/logic/providerUpdateEntries";
import { deriveNoraUpdateState } from "@/components/app/logic/noraUpdateState";
import type { ProviderUpdateNotice } from "@shared/types/provider/update.types";
import assert from "node:assert/strict";
import test from "node:test";

const claude: ProviderUpdateNotice = { toolId: "claude", label: "Claude Code", installedVersion: "2.0.0", latestVersion: "2.1.0" };
const codex: ProviderUpdateNotice = { toolId: "codex", label: "Codex", installedVersion: "0.40.0", latestVersion: "0.45.0" };

const software = (statuses: Record<string, "available" | "current">) => ({ providers: [claude, codex].map(({ toolId, label, installedVersion, latestVersion }) =>
  ({ id: toolId, label, installed: true, version: installedVersion, latest: latestVersion, update: { status: statuses[toolId] } })) });
const outdated = software({ claude: "available", codex: "available" });

test("a provider updated from elsewhere leaves the sidebar", () => {
  const entries = setProviderUpdateStatus(createProviderUpdateEntries(readUpdateNotices(outdated)), "claude", "dismissed");
  assert.deepEqual(selectDismissedNotices(entries, outdated), [claude]);
  assert.deepEqual(selectDismissedNotices(entries, software({ claude: "current", codex: "available" })), []);
});

test("only providers dismissed without updating surface in the sidebar", () => {
  let entries = createProviderUpdateEntries([claude, codex]);
  assert.deepEqual(selectDismissedNotices(entries, outdated), [], "toasts still showing");

  entries = setProviderUpdateStatus(entries, "claude", "dismissed");
  entries = setProviderUpdateStatus(entries, "codex", "updating");
  assert.deepEqual(selectDismissedNotices(entries, outdated), [claude]);

  entries = setProviderUpdateStatus(entries, "claude", "updating");
  assert.deepEqual(selectDismissedNotices(entries, outdated), []);
});

test("a started update is not demoted by its toast closing afterwards", () => {
  let entries = setProviderUpdateStatus(createProviderUpdateEntries([codex]), "codex", "updating");
  entries = setProviderUpdateStatus(entries, "codex", "dismissed");
  assert.deepEqual(selectDismissedNotices(entries, outdated), []);
});

test("Nora update state follows the updater, falling back to a Linux release", () => {
  const linux = { kind: "available" as const, currentVersion: "0.2.2", latestVersion: "0.2.3", updateCommand: "apt", releaseUrl: "https://example.test" };
  assert.equal(deriveNoraUpdateState(null, null), null);
  assert.deepEqual(deriveNoraUpdateState({ kind: "available", currentVersion: "0.2.2", latestVersion: "0.2.3" }, null), { phase: "available", latestVersion: "0.2.3" });
  assert.equal(deriveNoraUpdateState({ kind: "up-to-date", currentVersion: "0.2.2", latestVersion: "0.2.2" }, null), null);
  assert.deepEqual(deriveNoraUpdateState({ kind: "downloaded", currentVersion: "0.2.2", latestVersion: "0.2.3", releaseNotes: null }, null), { phase: "ready", latestVersion: "0.2.3" });
  assert.deepEqual(deriveNoraUpdateState({ kind: "downloading", currentVersion: "0.2.2", latestVersion: "0.2.3", releaseNotes: null }, linux), { phase: "downloading", latestVersion: "0.2.3" });
  assert.deepEqual(deriveNoraUpdateState({ kind: "unsupported", currentVersion: "0.2.2", reason: "linux" }, linux), { phase: "manual", latestVersion: "0.2.3" });
});
