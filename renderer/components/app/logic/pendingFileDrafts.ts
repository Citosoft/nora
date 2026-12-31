import type { FileEditorTab } from "@/components/app/types";

type FileDraftKey = Pick<FileEditorTab, "projectId" | "path">;

const pending = new Map<string, () => string>();
const keyOf = ({ projectId, path }: FileDraftKey): string => `${projectId}\0${path}`;

/** Records that an editor holds text its tab does not have yet. `settle` publishes that text and returns it. */
export function registerPendingFileDraft(file: FileDraftKey, settle: () => string): void {
  pending.set(keyOf(file), settle);
}

export function clearPendingFileDraft(file: FileDraftKey): void {
  pending.delete(keyOf(file));
}

/** The text with everything typed so far. */
export function settleFileText(file: FileDraftKey, current: string): string {
  return pending.get(keyOf(file))?.() ?? current;
}

/** The tab with everything typed so far. Use before acting on a tab's content (saving it, or closing it). */
export function settleFileDraft(tab: FileEditorTab): FileEditorTab {
  const content = settleFileText(tab, tab.content);
  return content === tab.content ? tab : { ...tab, content };
}
