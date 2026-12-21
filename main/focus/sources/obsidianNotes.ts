import { createHash } from "node:crypto";
import { externalUrlSchema } from "@shared/focus/home";
import type { ExternalCandidate, FocusWorkspace } from "@main/types/focus/home.types";
import type { ObsidianSignalsDeps } from "@main/types/focus/sources.types";

const MAX_NOTES_TO_READ = 5;
const MAX_TODOS = 6;
const RECENT_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;
const TODO_LINE = /^\s*[-*]\s+\[\s\]\s+(.+?)\s*$/;

function safeUrl(value: string | null | undefined): string | null {
  if (!value) return null;
  const parsed = externalUrlSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

export async function collectObsidianNoteSignals(
  workspaces: readonly FocusWorkspace[],
  deps: ObsidianSignalsDeps
): Promise<ExternalCandidate[]> {
  if (!deps.obsidian.isEnabled()) return [];
  const now = (deps.now ?? Date.now)();
  const folderToWorkspace = new Map<string, string>();
  for (const workspace of workspaces) {
    const target = deps.obsidian.resolveWorkspaceTarget(workspace.id);
    if (target?.folder) folderToWorkspace.set(target.folder.toLowerCase(), workspace.id);
  }
  const listed = await deps.obsidian.listNotes({ folder: "", limit: 12 });
  const recent = listed.notes
    .filter((note) => Number.isFinite(note.modifiedAt) && now - note.modifiedAt <= RECENT_WINDOW_MS)
    .slice(0, MAX_NOTES_TO_READ);
  const out: ExternalCandidate[] = [];
  for (const summary of recent) {
    if (out.length >= MAX_TODOS) break;
    try {
      const note = await deps.obsidian.readNote({ path: summary.path, vaultId: listed.vaultId });
      const topFolder = summary.path.split("/")[0]?.toLowerCase() ?? "";
      const workspaceId = folderToWorkspace.get(topFolder);
      for (const line of note.content.split(/\r?\n/)) {
        if (out.length >= MAX_TODOS) break;
        const match = TODO_LINE.exec(line);
        if (!match) continue;
        const text = match[1].trim();
        if (text.length < 3) continue;
        const key = createHash("sha256").update(`obsidian:${listed.vaultId}:${summary.path}:${text}`).digest("hex");
        out.push({
          key,
          external: {
            category: "note",
            title: text.slice(0, 180),
            source: `Obsidian · ${note.title}`.slice(0, 120),
            detail: `Unchecked task in note "${note.title}" (${summary.path})`.slice(0, 600),
            at: new Date(summary.modifiedAt).toISOString(),
            url: safeUrl(note.obsidianUri),
            ...(workspaceId && { workspaceId })
          }
        });
      }
    } catch {
      // Skip unreadable notes without failing triage.
    }
  }
  return out;
}
