import {
  hasReleaseNotesContent,
  parseReleaseNotesMarkdown,
  parseReleaseNotesPayload,
  shouldSeedLastSeenAppVersion,
  shouldShowPostUpdateReleaseNotes
} from "@/components/app/logic/releaseNotes";
import assert from "node:assert/strict";
import test from "node:test";

test("parseReleaseNotesMarkdown groups sections and omits empty headings", () => {
  const markdown = [
    "### Features",
    "",
    "### Improvements",
    "",
    "- Faster startup.",
    "",
    "### Fixes",
    "",
    "- Restore Clerk dependency.",
    "- Log fatal errors",
    "  and exit cleanly."
  ].join("\n");

  const parsed = parseReleaseNotesMarkdown(markdown);
  assert.equal(parsed.fallbackMarkdown, "");
  assert.deepEqual(parsed.sections, [
    {
      kind: "improvements",
      title: "Improvements",
      items: ["Faster startup."]
    },
    {
      kind: "fixes",
      title: "Fixes",
      items: [
        "Restore Clerk dependency.",
        "Log fatal errors and exit cleanly."
      ]
    }
  ]);
});

test("parseReleaseNotesMarkdown falls back to raw markdown when unstructured", () => {
  const parsed = parseReleaseNotesMarkdown("Plain release notes without section headings.");
  assert.deepEqual(parsed.sections, []);
  assert.equal(parsed.fallbackMarkdown, "Plain release notes without section headings.");
});

test("parseReleaseNotesPayload validates fields and applies fallback version", () => {
  assert.deepEqual(parseReleaseNotesPayload({ version: "2.1.0", markdown: "### Fixes\n- Bug" }, "2.0.0"), {
    version: "2.1.0",
    markdown: "### Fixes\n- Bug"
  });
  assert.deepEqual(parseReleaseNotesPayload(null, "2.1.0"), {
    version: "2.1.0",
    markdown: ""
  });
  assert.equal(hasReleaseNotesContent({ version: "2.1.0", markdown: "" }), false);
  assert.equal(hasReleaseNotesContent({ version: "2.1.0", markdown: "### Fixes\n- One" }), true);
});

test("post-update visibility seeds fresh installs without showing the dialog", () => {
  assert.equal(shouldSeedLastSeenAppVersion({ lastSeenVersion: null, isExistingInstall: false }), true);
  assert.equal(shouldSeedLastSeenAppVersion({ lastSeenVersion: null, isExistingInstall: true }), false);
  assert.equal(shouldSeedLastSeenAppVersion({ lastSeenVersion: "2.0.10", isExistingInstall: true }), false);

  assert.equal(
    shouldShowPostUpdateReleaseNotes({
      currentVersion: "2.1.0",
      lastSeenVersion: null,
      isExistingInstall: false,
      dismissed: false,
      blocked: false
    }),
    false
  );
});

test("post-update visibility opens once for upgraded versions and ignores same or older versions", () => {
  assert.equal(
    shouldShowPostUpdateReleaseNotes({
      currentVersion: "2.1.0",
      lastSeenVersion: "2.0.10",
      isExistingInstall: true,
      dismissed: false,
      blocked: false
    }),
    true
  );
  assert.equal(
    shouldShowPostUpdateReleaseNotes({
      currentVersion: "2.1.0",
      lastSeenVersion: null,
      isExistingInstall: true,
      dismissed: false,
      blocked: false
    }),
    true
  );
  assert.equal(
    shouldShowPostUpdateReleaseNotes({
      currentVersion: "2.1.0",
      lastSeenVersion: "2.1.0",
      isExistingInstall: true,
      dismissed: false,
      blocked: false
    }),
    false
  );
  assert.equal(
    shouldShowPostUpdateReleaseNotes({
      currentVersion: "2.1.0",
      lastSeenVersion: "2.2.0",
      isExistingInstall: true,
      dismissed: false,
      blocked: false
    }),
    false
  );
  assert.equal(
    shouldShowPostUpdateReleaseNotes({
      currentVersion: "2.1.0",
      lastSeenVersion: "2.0.10",
      isExistingInstall: true,
      dismissed: true,
      blocked: false
    }),
    false
  );
  assert.equal(
    shouldShowPostUpdateReleaseNotes({
      currentVersion: "2.1.0",
      lastSeenVersion: "2.0.10",
      isExistingInstall: true,
      dismissed: false,
      blocked: true
    }),
    false
  );
});
