/** A local Obsidian vault discovered from Obsidian's own obsidian.json config. */
export interface DiscoveredObsidianVault {
  id: string;
  name: string;
  path: string;
  open?: boolean;
  exists: boolean;
}

/** Summary of a note inside an Obsidian vault. */
export interface ObsidianNoteSummary {
  /** Vault-relative POSIX path (e.g. "Projects/nora-oss/Progress.md"). */
  path: string;
  /** Note title (filename without `.md`). */
  title: string;
  /** Parent folder relative to vault root ("" for root). */
  folder: string;
  /** Last modified timestamp in epoch milliseconds. */
  modifiedAt: number;
  /** File size in bytes. */
  sizeBytes: number;
  /** Deep link that opens this note in Obsidian. */
  obsidianUri: string;
}

/** Full note read payload returned by Nora's Obsidian service and MCP tool. */
export interface ObsidianNoteDetail extends ObsidianNoteSummary {
  content: string;
  /** Raw YAML frontmatter block without `---` delimiters, if present. */
  frontmatterRaw: string | null;
  /** Parsed key/value pairs for flat frontmatter fields (strings, numbers, booleans, string arrays). */
  frontmatter: Record<string, string | number | boolean | string[]>;
  /** Deduplicated outgoing `[[wikilink]]` targets found in the note body. */
  wikilinks: string[];
  /** Deduplicated `#tags` found in frontmatter or body. */
  tags: string[];
}

/** Single search match returned by `obsidian_search`. */
export interface ObsidianSearchHit {
  path: string;
  title: string;
  folder: string;
  obsidianUri: string;
  /** Brief excerpt around the first match (or title/tag match). */
  excerpt: string;
  /** Match source hint: title, tag, frontmatter, or content. */
  matchedIn: "title" | "tag" | "frontmatter" | "content";
}

/** Result of writing or appending a note in an Obsidian vault. */
export interface ObsidianWriteResult {
  vaultId: string;
  vaultName: string;
  path: string;
  created: boolean;
  obsidianUri: string;
}

/** Resolved Obsidian target for a specific workspace. */
export interface ResolvedObsidianWorkspaceTarget {
  vaultId: string;
  vaultName: string;
  vaultPath: string;
  folder: string | null;
  pinnedNotes: string[];
}
