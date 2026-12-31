import {
  resolveDefaultMarkdownView,
  resolveMarkdownPreviewContent
} from "@/components/app/logic/fileEditorMarkdownView";
import assert from "node:assert/strict";
import test from "node:test";

test("resolveDefaultMarkdownView opens task markdown files in preview mode by default", () => {
  assert.equal(resolveDefaultMarkdownView(".nora/tasks/task-1.md"), "preview");
  assert.equal(resolveDefaultMarkdownView(".nora/tasks/completed/task-1.md"), "preview");
  assert.equal(resolveDefaultMarkdownView(".nora\\tasks\\task-1.markdown"), "preview");
});

test("resolveDefaultMarkdownView keeps edit as the default for non-task markdown files", () => {
  assert.equal(resolveDefaultMarkdownView("README.md"), "edit");
  assert.equal(resolveDefaultMarkdownView(".nora/notes/meeting.md"), "edit");
  assert.equal(resolveDefaultMarkdownView(".nora/specs/plan.md"), "edit");
});

test("resolveDefaultMarkdownView honors an explicit caller override", () => {
  assert.equal(resolveDefaultMarkdownView("README.md", "preview"), "preview");
  assert.equal(resolveDefaultMarkdownView(".nora/tasks/task-1.md", "edit"), "edit");
  assert.equal(resolveDefaultMarkdownView(".nora/tasks/task-1.md", "hybrid"), "hybrid");
});

test("resolveMarkdownPreviewContent strips YAML frontmatter for task files only", () => {
  const withFrontmatter = [
    "---",
    "due: 2026-12-30",
    "source:",
    "  system: github",
    "  external-id: '42'",
    "---",
    "",
    "# Ship feature",
    "",
    "Details here."
  ].join("\n");

  assert.equal(
    resolveMarkdownPreviewContent(".nora/tasks/task-1.md", withFrontmatter),
    "\n# Ship feature\n\nDetails here."
  );
  assert.equal(
    resolveMarkdownPreviewContent("README.md", withFrontmatter),
    withFrontmatter
  );
});
