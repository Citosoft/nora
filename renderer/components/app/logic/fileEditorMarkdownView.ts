import { parseTaskDocument } from "@shared/tasks/taskSource";
import { isWorkspaceTaskMarkdownPath } from "@/components/app/logic/workspaceNoraPaths";
import type { MarkdownEditorTabView } from "@/components/app/types/fileEditor.types";

/** Tasks open in preview by default so reading and starting them comes before editing raw Markdown. */
export function resolveDefaultMarkdownView(
  pathName: string,
  explicitDefault?: MarkdownEditorTabView
): MarkdownEditorTabView {
  if (explicitDefault) {
    return explicitDefault;
  }
  return isWorkspaceTaskMarkdownPath(pathName) ? "preview" : "edit";
}

/** Strips task YAML frontmatter from rendered previews while keeping the raw source intact in Edit mode. */
export function resolveMarkdownPreviewContent(pathName: string, content: string): string {
  return isWorkspaceTaskMarkdownPath(pathName) ? parseTaskDocument(content).body : content;
}
