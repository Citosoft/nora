export type FrontmatterValue = string | number | boolean | string[];

export interface ParsedObsidianMarkdown {
  frontmatterRaw: string | null;
  frontmatter: Record<string, FrontmatterValue>;
  body: string;
  wikilinks: string[];
  tags: string[];
}

const FRONTMATTER_REGEX = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/;
const WIKILINK_REGEX = /\[\[([^\]|#]+)(?:#[^\]|]+)?(?:\|[^\]]+)?\]\]/g;
const INLINE_TAG_REGEX = /(?:^|[\s(])#([A-Za-z0-9][A-Za-z0-9_/-]*)/g;

function unquoteYamlScalar(value: string): string {
  const trimmed = value.trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return trimmed.slice(1, -1);
  }
  return trimmed;
}

function parseYamlScalar(raw: string): string | number | boolean {
  const trimmed = raw.trim();
  if (trimmed === "true") return true;
  if (trimmed === "false") return false;
  if (/^-?\d+(?:\.\d+)?$/.test(trimmed)) return Number(trimmed);
  return unquoteYamlScalar(trimmed);
}

/**
 * Parses flat YAML frontmatter fields (scalars, inline arrays `[a, b]`, and block lists `- item`).
 * Keeps raw frontmatter intact so unrecognized complex YAML is never silently corrupted.
 */
export function parseFrontmatterBlock(raw: string): Record<string, FrontmatterValue> {
  const result: Record<string, FrontmatterValue> = {};
  const lines = raw.split(/\r?\n/);
  let activeArrayKey: string | null = null;

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;

    if (activeArrayKey && /^\s*-\s+/.test(line)) {
      const item = unquoteYamlScalar(line.replace(/^\s*-\s+/, ""));
      const current = result[activeArrayKey];
      if (Array.isArray(current) && item.length > 0) {
        current.push(item);
      }
      continue;
    }

    activeArrayKey = null;
    const match = /^([A-Za-z0-9_.-]+)\s*:\s*(.*)$/.exec(line);
    if (!match) continue;
    const [, key, rawValue] = match;
    const value = rawValue.trim();

    if (value === "") {
      result[key] = [];
      activeArrayKey = key;
      continue;
    }

    if (value.startsWith("[") && value.endsWith("]")) {
      const inner = value.slice(1, -1).trim();
      result[key] = inner
        ? inner.split(",").map((item) => unquoteYamlScalar(item)).filter((item) => item.length > 0)
        : [];
      continue;
    }

    result[key] = parseYamlScalar(value);
  }

  return result;
}

function formatYamlScalar(value: string | number | boolean): string {
  if (typeof value === "boolean" || typeof value === "number") return String(value);
  if (/^$|[:#[\]{},&*!?|>'"%@`\n\r]|^\s|\s$/.test(value)) {
    return JSON.stringify(value);
  }
  return value;
}

function serializeFrontmatter(fields: Record<string, FrontmatterValue>): string {
  const lines: string[] = [];
  for (const [key, value] of Object.entries(fields)) {
    if (Array.isArray(value)) {
      if (value.length === 0) {
        lines.push(`${key}: []`);
      } else {
        lines.push(`${key}:`);
        for (const item of value) {
          lines.push(`  - ${formatYamlScalar(item)}`);
        }
      }
    } else {
      lines.push(`${key}: ${formatYamlScalar(value)}`);
    }
  }
  return lines.join("\n");
}

export function parseObsidianMarkdown(content: string): ParsedObsidianMarkdown {
  const match = FRONTMATTER_REGEX.exec(content);
  const frontmatterRaw = match ? match[1] : null;
  const frontmatter = frontmatterRaw !== null ? parseFrontmatterBlock(frontmatterRaw) : {};
  const body = match ? content.slice(match[0].length) : content;

  const wikilinksSet = new Set<string>();
  for (const linkMatch of body.matchAll(WIKILINK_REGEX)) {
    const target = linkMatch[1]?.trim();
    if (target) wikilinksSet.add(target);
  }

  const tagsSet = new Set<string>();
  const fmTags = frontmatter.tags ?? frontmatter.tag;
  if (Array.isArray(fmTags)) {
    for (const tag of fmTags) {
      const cleaned = tag.replace(/^#/, "").trim();
      if (cleaned) tagsSet.add(cleaned);
    }
  } else if (typeof fmTags === "string") {
    for (const tag of fmTags.split(/[,\s]+/)) {
      const cleaned = tag.replace(/^#/, "").trim();
      if (cleaned) tagsSet.add(cleaned);
    }
  }

  // Strip fenced code blocks before scanning inline tags.
  const bodyWithoutCode = body.replace(/```[\s\S]*?```/g, "");
  for (const tagMatch of bodyWithoutCode.matchAll(INLINE_TAG_REGEX)) {
    const tag = tagMatch[1]?.trim();
    if (tag) tagsSet.add(tag);
  }

  return {
    frontmatterRaw,
    frontmatter,
    body,
    wikilinks: [...wikilinksSet],
    tags: [...tagsSet]
  };
}

/**
 * Merges updated frontmatter fields into markdown content. If `content` already has
 * frontmatter, its parsed fields are merged with `updates` (updates win); otherwise a
 * new frontmatter block is prepended.
 */
export function mergeFrontmatterIntoMarkdown(
  content: string,
  updates: Record<string, FrontmatterValue>
): string {
  if (Object.keys(updates).length === 0) return content;
  const parsed = parseObsidianMarkdown(content);
  const merged: Record<string, FrontmatterValue> = {
    ...parsed.frontmatter,
    ...updates
  };
  const serialized = serializeFrontmatter(merged);
  const body = parsed.body.replace(/^\r?\n/, "");
  return `---\n${serialized}\n---\n\n${body}`;
}

/**
 * Appends `addition` to the end of a note or directly at the end of a matching Markdown heading section.
 * If `heading` is provided and not found, appends a new `## <heading>` section at the bottom of the note.
 */
export function appendToMarkdownSection(
  existing: string,
  addition: string,
  heading?: string
): string {
  const cleanAddition = addition.trimEnd();
  if (!cleanAddition) return existing;

  if (!heading || !heading.trim()) {
    if (!existing.trim()) return `${cleanAddition}\n`;
    const separator = existing.endsWith("\n\n") ? "" : existing.endsWith("\n") ? "\n" : "\n\n";
    return `${existing}${separator}${cleanAddition}\n`;
  }

  const normalizedTarget = heading.trim().replace(/^#+\s*/, "").toLowerCase();
  const lines = existing.split(/\r?\n/);
  let matchIndex = -1;
  let matchLevel = 0;

  for (let index = 0; index < lines.length; index += 1) {
    const headingMatch = /^(#{1,6})\s+(.+?)\s*#*$/.exec(lines[index]);
    if (!headingMatch) continue;
    if (headingMatch[2].trim().toLowerCase() === normalizedTarget) {
      matchIndex = index;
      matchLevel = headingMatch[1].length;
      break;
    }
  }

  if (matchIndex === -1) {
    const headingLine = /^#{1,6}\s+/.test(heading.trim()) ? heading.trim() : `## ${heading.trim()}`;
    if (!existing.trim()) return `${headingLine}\n\n${cleanAddition}\n`;
    const separator = existing.endsWith("\n\n") ? "" : existing.endsWith("\n") ? "\n" : "\n\n";
    return `${existing}${separator}${headingLine}\n\n${cleanAddition}\n`;
  }

  let insertIndex = lines.length;
  for (let index = matchIndex + 1; index < lines.length; index += 1) {
    const headingMatch = /^(#{1,6})\s+/.exec(lines[index]);
    if (headingMatch && headingMatch[1].length <= matchLevel) {
      insertIndex = index;
      break;
    }
  }

  // Trim trailing blank lines inside the section so we insert cleanly before the next heading.
  let contentEnd = insertIndex;
  while (contentEnd > matchIndex + 1 && lines[contentEnd - 1].trim() === "") {
    contentEnd -= 1;
  }

  const before = lines.slice(0, contentEnd);
  const after = lines.slice(insertIndex);
  const additionLines = cleanAddition.split(/\r?\n/);

  const combined: string[] = [...before];
  if (contentEnd === matchIndex + 1) {
    combined.push("");
  }
  combined.push(...additionLines);
  if (after.length > 0) {
    combined.push("");
    combined.push(...after);
  }
  return `${combined.join("\n").replace(/\n*$/, "")}\n`;
}
