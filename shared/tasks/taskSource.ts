import { isMap, parse, parseDocument, stringify } from "yaml";
import { z } from "zod";
import { normalizeTaskDueDate } from "@shared/tasks/taskDueDate";
import type { TaskDocument, TaskDocumentPatch, TaskSource } from "@shared/types/tasks/taskSource.types";

const FRONTMATTER_PATTERN = /^---\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/;

const optionalText = z.preprocess(
  (value) => (typeof value === "number" ? String(value) : value),
  z.string().trim().min(1).max(2_000).nullable().optional().catch(null)
).transform((value) => value ?? null);

/** Frontmatter keys use kebab-case so the file reads naturally when edited by hand. */
const taskSourceFrontmatterSchema = z.object({
  system: z.string().trim().min(1).max(200),
  "external-id": optionalText,
  url: optionalText,
  "connector-id": optionalText,
  "import-source-id": optionalText
});

function splitFrontmatter(content: string): { yaml: string; body: string } | null {
  const match = FRONTMATTER_PATTERN.exec(content);
  return match ? { yaml: match[1] ?? "", body: content.slice(match[0].length) } : null;
}

function readSource(value: unknown): TaskSource | null {
  const parsed = taskSourceFrontmatterSchema.safeParse(value);
  if (!parsed.success) return null;
  const source = parsed.data;
  return {
    system: source.system,
    externalId: source["external-id"],
    url: source.url,
    connectorId: source["connector-id"],
    importSourceId: source["import-source-id"]
  };
}

/** The frontmatter form of a source, omitting empty fields. */
function sourceFields(source: TaskSource): Record<string, string> {
  const fields: Record<string, string> = { system: source.system };
  if (source.externalId) fields["external-id"] = source.externalId;
  if (source.url) fields.url = source.url;
  if (source.connectorId) fields["connector-id"] = source.connectorId;
  if (source.importSourceId) fields["import-source-id"] = source.importSourceId;
  return fields;
}

function withTitle(body: string, title: string): string {
  return /^#\s+.*$/m.test(body) ? body.replace(/^#\s+.*$/m, `# ${title}`) : `# ${title}\n\n${body.replace(/^\s+/, "")}`;
}

/** Splits a task file into its frontmatter fields (invalid ones read as absent) and the Markdown body. */
export function parseTaskDocument(content: string): TaskDocument {
  const split = splitFrontmatter(content);
  if (!split) return { source: null, dueDate: null, body: content };
  let raw: unknown;
  try {
    raw = parse(split.yaml);
  } catch {
    return { source: null, dueDate: null, body: split.body };
  }
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return { source: null, dueDate: null, body: split.body };
  const fields = raw as Record<string, unknown>;
  return { source: readSource(fields.source), dueDate: normalizeTaskDueDate(fields.due), body: split.body };
}

/** Builds a new task file: frontmatter for whichever fields are set, followed by the Markdown body. */
export function serializeTaskDocument({ source, dueDate, body }: TaskDocument): string {
  const fields: Record<string, unknown> = {};
  if (dueDate) fields.due = dueDate;
  if (source) fields.source = sourceFields(source);
  if (Object.keys(fields).length === 0) return body;
  return `---\n${stringify(fields).trimEnd()}\n---\n\n${body.replace(/^\s+/, "")}`;
}

/**
 * Changes fields of an existing task file in place, keeping any other frontmatter keys, comments and the rest of
 * the body. Throws when the existing frontmatter is not valid YAML, rather than overwriting what someone wrote.
 */
export function updateTaskDocument(content: string, patch: TaskDocumentPatch): string {
  const split = splitFrontmatter(content);
  const body = patch.title === undefined ? (split?.body ?? content) : withTitle(split?.body ?? content, patch.title);
  const document = parseDocument(split?.yaml ?? "");
  if (document.errors.length > 0 || (document.contents !== null && !isMap(document.contents))) {
    throw new Error("The task's frontmatter is not valid YAML. Fix it in the editor and try again.");
  }
  if (patch.dueDate !== undefined) {
    if (patch.dueDate) document.set("due", patch.dueDate);
    else document.delete("due");
  }
  if (patch.source !== undefined) {
    if (patch.source) document.set("source", document.createNode(sourceFields(patch.source)));
    else document.delete("source");
  }
  const yaml = isMap(document.contents) && document.contents.items.length > 0 ? document.toString().trimEnd() : "";
  if (!yaml) return split ? body.replace(/^\s+/, "") : body;
  return `---\n${yaml}\n---\n${split ? "" : "\n"}${split ? body : body.replace(/^\s+/, "")}`;
}

/** Whether a task's source names the given external item: the same id in the same system (by connector when both have one). */
export function isSameTaskSourceItem(source: TaskSource, item: Pick<TaskSource, "system" | "externalId" | "connectorId">): boolean {
  if (!source.externalId || source.externalId !== item.externalId) return false;
  if (source.connectorId && item.connectorId) return source.connectorId === item.connectorId;
  return source.system.trim().toLocaleLowerCase() === item.system.trim().toLocaleLowerCase();
}

/** Host of the source link, used to show the originating system's icon. */
export function taskSourceDomain(source: TaskSource): string | null {
  if (!source.url) return null;
  try {
    const { protocol, hostname } = new URL(source.url);
    return protocol === "http:" || protocol === "https:" ? hostname : null;
  } catch {
    return null;
  }
}
