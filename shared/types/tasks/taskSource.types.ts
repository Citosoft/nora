/**
 * Where a task came from, kept in the task file's YAML frontmatter (`source:`) so it travels with the file.
 * Tasks created in Nora without an external origin have no source (`null`).
 */
export interface TaskSource {
  /** Display name of the originating system, e.g. "Linear" or the connector's name. */
  system: string;
  /** The item's id in the originating system; used to avoid importing it twice. */
  externalId: string | null;
  /** Link back to the item in the originating system. */
  url: string | null;
  /** Nora connector the task was imported through, when it came from one. */
  connectorId: string | null;
  /** Saved task import source that created the task, when an automated sync did. */
  importSourceId: string | null;
}

/** A task file split into its frontmatter fields and the Markdown body shown to people. */
export interface TaskDocument {
  source: TaskSource | null;
  /** Calendar due date as `YYYY-MM-DD` (no time or time zone), from the `due:` frontmatter key. */
  dueDate: string | null;
  body: string;
}

/** Fields to change in an existing task file; omitted fields are left as they are, `null` clears one. */
export interface TaskDocumentPatch {
  title?: string;
  source?: TaskSource | null;
  dueDate?: string | null;
}

/** How a due date relates to today, for highlighting. */
export type TaskDueStatus = "overdue" | "today" | "soon" | "later";
