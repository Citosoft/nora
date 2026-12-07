import fs from "node:fs/promises";
import path from "node:path";
import {
  buildObsidianUri,
  normalizeVaultRelativePath,
  resolveObsidianWorkspaceTarget
} from "@shared/obsidian/settings";
import type {
  ObsidianNoteDetail,
  ObsidianNoteSummary,
  ObsidianSearchHit,
  ObsidianWriteResult
} from "@shared/types/obsidian/obsidian.types";
import type { ObsidianSettings, ObsidianVaultConfig } from "@shared/types/obsidian/settings.types";
import type {
  ObsidianAppendNoteInput,
  ObsidianListNotesInput,
  ObsidianReadNoteInput,
  ObsidianSearchInput,
  ObsidianVaultService,
  ObsidianVaultStructure,
  ObsidianWriteNoteInput
} from "@main/types/obsidian/obsidian.types";
import { discoverObsidianVaults } from "./discovery";
import {
  appendToMarkdownSection,
  mergeFrontmatterIntoMarkdown,
  parseObsidianMarkdown
} from "./markdown";

const DEFAULT_LIST_LIMIT = 100;
const MAX_LIST_LIMIT = 300;
const DEFAULT_SEARCH_LIMIT = 30;
const MAX_SEARCH_LIMIT = 100;
const MAX_NOTE_READ_BYTES = 512 * 1024;
const MAX_NOTE_WRITE_CHARS = 250_000;
const DEFAULT_PINNED_DIGEST_CHARS = 6000;
const MAX_SCAN_FILES = 5000;
const IGNORED_DIRS = new Set([".obsidian", ".git", ".trash", "node_modules"]);

function ensureMarkdownExtension(relativePath: string): string {
  return relativePath.toLowerCase().endsWith(".md") ? relativePath : `${relativePath}.md`;
}

function toPosixRelative(rootDir: string, fullPath: string): string {
  return path.relative(rootDir, fullPath).split(path.sep).join("/");
}

function noteTitleFromRelative(relativePath: string): string {
  const base = relativePath.split("/").pop() ?? relativePath;
  return base.replace(/\.md$/i, "");
}

function noteFolderFromRelative(relativePath: string): string {
  const lastSlash = relativePath.lastIndexOf("/");
  return lastSlash === -1 ? "" : relativePath.slice(0, lastSlash);
}

function isInsideRoot(rootRealPath: string, candidatePath: string): boolean {
  const relative = path.relative(rootRealPath, candidatePath);
  return relative === "" || (!relative.startsWith("..") && !path.isAbsolute(relative));
}

async function resolveSafeVaultRoot(vault: ObsidianVaultConfig): Promise<string> {
  try {
    const resolved = await fs.realpath(vault.path);
    const stats = await fs.stat(resolved);
    if (!stats.isDirectory()) {
      throw new Error(`Obsidian vault "${vault.name}" path is not a directory.`);
    }
    return resolved;
  } catch (error) {
    if (error instanceof Error && error.message.includes("not a directory")) throw error;
    throw new Error(`Obsidian vault "${vault.name}" could not be found at ${vault.path}.`);
  }
}

/**
 * Resolves a vault-relative path inside `vaultRootReal`, rejecting traversal, `.obsidian/`,
 * and symlinks that resolve outside the vault root.
 */
async function resolveContainedPath(
  vaultRootReal: string,
  relativePath: string,
  options?: { allowMissing?: boolean }
): Promise<{ normalized: string; absolute: string }> {
  const normalized = normalizeVaultRelativePath(relativePath);
  if (!normalized) {
    throw new Error(`Invalid Obsidian vault path: "${relativePath}".`);
  }
  const absolute = path.resolve(vaultRootReal, ...normalized.split("/"));
  if (!isInsideRoot(vaultRootReal, absolute)) {
    throw new Error(`Path "${relativePath}" escapes the Obsidian vault root.`);
  }

  try {
    const realTarget = await fs.realpath(absolute);
    if (!isInsideRoot(vaultRootReal, realTarget)) {
      throw new Error(`Path "${relativePath}" points outside the Obsidian vault.`);
    }
    return { normalized, absolute: realTarget };
  } catch (error) {
    if (options?.allowMissing && (error as NodeJS.ErrnoException)?.code === "ENOENT") {
      // Walk up to the nearest existing ancestor to ensure no symlink escapes the vault.
      let ancestor = path.dirname(absolute);
      while (ancestor.length >= vaultRootReal.length && ancestor !== path.dirname(ancestor)) {
        try {
          const realAncestor = await fs.realpath(ancestor);
          if (!isInsideRoot(vaultRootReal, realAncestor)) {
            throw new Error(`Parent directory of "${relativePath}" points outside the Obsidian vault.`);
          }
          break;
        } catch (ancestorError) {
          if ((ancestorError as NodeJS.ErrnoException)?.code !== "ENOENT") {
            throw ancestorError;
          }
          ancestor = path.dirname(ancestor);
        }
      }
      return { normalized, absolute };
    }
    throw error;
  }
}

async function walkVaultMarkdownFiles(
  vaultRootReal: string,
  startDir: string
): Promise<{ folders: string[]; files: Array<{ absolute: string; relative: string; modifiedAt: number; sizeBytes: number }> }> {
  const folders: string[] = [];
  const files: Array<{ absolute: string; relative: string; modifiedAt: number; sizeBytes: number }> = [];
  const queue: string[] = [startDir];

  while (queue.length > 0 && files.length < MAX_SCAN_FILES) {
    const current = queue.shift()!;
    let entries;
    try {
      entries = await fs.readdir(current, { withFileTypes: true });
    } catch {
      continue;
    }

    for (const entry of entries) {
      if (entry.name.startsWith(".") && IGNORED_DIRS.has(entry.name)) continue;
      if (IGNORED_DIRS.has(entry.name)) continue;
      const fullPath = path.join(current, entry.name);
      if (entry.isSymbolicLink()) {
        try {
          const realTarget = await fs.realpath(fullPath);
          if (!isInsideRoot(vaultRootReal, realTarget)) continue;
          const stats = await fs.stat(realTarget);
          if (stats.isDirectory()) {
            const relDir = toPosixRelative(vaultRootReal, fullPath);
            if (relDir) folders.push(relDir);
            queue.push(fullPath);
          } else if (stats.isFile() && entry.name.toLowerCase().endsWith(".md")) {
            files.push({
              absolute: realTarget,
              relative: toPosixRelative(vaultRootReal, fullPath),
              modifiedAt: stats.mtimeMs,
              sizeBytes: stats.size
            });
          }
        } catch {
          continue;
        }
        continue;
      }

      if (entry.isDirectory()) {
        const relDir = toPosixRelative(vaultRootReal, fullPath);
        if (relDir) folders.push(relDir);
        queue.push(fullPath);
      } else if (entry.isFile() && entry.name.toLowerCase().endsWith(".md")) {
        try {
          const stats = await fs.stat(fullPath);
          files.push({
            absolute: fullPath,
            relative: toPosixRelative(vaultRootReal, fullPath),
            modifiedAt: stats.mtimeMs,
            sizeBytes: stats.size
          });
        } catch {
          continue;
        }
      }
      if (files.length >= MAX_SCAN_FILES) break;
    }
  }

  return { folders, files };
}

function buildExcerpt(text: string, matchIndex: number, matchLength: number): string {
  const start = Math.max(0, matchIndex - 60);
  const end = Math.min(text.length, matchIndex + matchLength + 120);
  const slice = text.slice(start, end).replace(/\s+/g, " ").trim();
  const prefix = start > 0 ? "…" : "";
  const suffix = end < text.length ? "…" : "";
  return `${prefix}${slice}${suffix}`;
}

export function createObsidianVaultService(options: {
  getSettings: () => ObsidianSettings;
  discoverVaults?: () => Promise<Awaited<ReturnType<typeof discoverObsidianVaults>>>;
}): ObsidianVaultService {
  const resolveVault = (vaultId: string | undefined, projectId?: string | null): {
    vault: ObsidianVaultConfig;
    defaultFolder: string | null;
  } => {
    const settings = options.getSettings();
    if (!settings.enabled) {
      throw new Error("Obsidian integration is disabled in Settings → Obsidian.");
    }
    if (settings.vaults.length === 0) {
      throw new Error("No Obsidian vault is connected yet. Connect a vault in Settings → Obsidian.");
    }
    if (vaultId) {
      const explicit = settings.vaults.find((item) => item.id === vaultId || item.name === vaultId);
      if (!explicit) {
        throw new Error(`Unknown Obsidian vault "${vaultId}".`);
      }
      const binding = projectId ? settings.workspaceBindings[projectId] : undefined;
      return {
        vault: explicit,
        defaultFolder: binding && (binding.vaultId === explicit.id || (!binding.vaultId && settings.defaultVaultId === explicit.id))
          ? binding.folder
          : null
      };
    }
    const target = resolveObsidianWorkspaceTarget(settings, projectId);
    if (!target) {
      throw new Error("No Obsidian vault is configured for this workspace.");
    }
    const vault = settings.vaults.find((item) => item.id === target.vaultId)!;
    return { vault, defaultFolder: target.folder };
  };

  const resolveScopeFolder = async (
    vaultRootReal: string,
    explicitFolder: string | undefined,
    defaultFolder: string | null
  ): Promise<{ folder: string | null; startDir: string }> => {
    // Passing "" or "/" explicitly opts out of the workspace default folder to search the full vault.
    if (explicitFolder === "" || explicitFolder === "/") {
      return { folder: null, startDir: vaultRootReal };
    }
    const chosen = explicitFolder !== undefined ? explicitFolder : defaultFolder;
    if (!chosen) {
      return { folder: null, startDir: vaultRootReal };
    }
    const resolved = await resolveContainedPath(vaultRootReal, chosen, { allowMissing: true });
    try {
      const stats = await fs.stat(resolved.absolute);
      if (!stats.isDirectory()) {
        return { folder: resolved.normalized, startDir: resolved.absolute };
      }
      return { folder: resolved.normalized, startDir: resolved.absolute };
    } catch {
      return { folder: resolved.normalized, startDir: resolved.absolute };
    }
  };

  return {
    isEnabled() {
      const settings = options.getSettings();
      return settings.enabled && settings.vaults.length > 0;
    },

    getSettings() {
      return options.getSettings();
    },

    listVaults() {
      return options.getSettings().vaults;
    },

    resolveWorkspaceTarget(projectId) {
      return resolveObsidianWorkspaceTarget(options.getSettings(), projectId);
    },

    async discoverLocalVaults() {
      return options.discoverVaults ? options.discoverVaults() : discoverObsidianVaults();
    },

    async listVaultStructure(vaultId: string): Promise<ObsidianVaultStructure> {
      const settings = options.getSettings();
      const vault = settings.vaults.find((item) => item.id === vaultId);
      if (!vault) {
        throw new Error(`Unknown Obsidian vault "${vaultId}".`);
      }
      const rootReal = await resolveSafeVaultRoot(vault);
      const { folders, files } = await walkVaultMarkdownFiles(rootReal, rootReal);
      folders.sort((a, b) => a.localeCompare(b));
      const notes = files.map((file) => file.relative).sort((a, b) => a.localeCompare(b));
      return { folders, notes };
    },

    async createFolder(vaultId: string, folderPath: string): Promise<string> {
      const settings = options.getSettings();
      const vault = settings.vaults.find((item) => item.id === vaultId);
      if (!vault) {
        throw new Error(`Unknown Obsidian vault "${vaultId}".`);
      }
      const rootReal = await resolveSafeVaultRoot(vault);
      const resolved = await resolveContainedPath(rootReal, folderPath, { allowMissing: true });
      await fs.mkdir(resolved.absolute, { recursive: true });
      return resolved.normalized;
    },

    async listNotes(input: ObsidianListNotesInput, projectId?: string | null) {
      const { vault, defaultFolder } = resolveVault(input.vaultId, projectId);
      const rootReal = await resolveSafeVaultRoot(vault);
      const { folder, startDir } = await resolveScopeFolder(rootReal, input.folder, defaultFolder);
      const limit = Math.max(1, Math.min(input.limit ?? DEFAULT_LIST_LIMIT, MAX_LIST_LIMIT));
      const tagFilter = input.tag?.replace(/^#/, "").trim().toLowerCase() ?? null;

      let files: Array<{ absolute: string; relative: string; modifiedAt: number; sizeBytes: number }> = [];
      try {
        const stats = await fs.stat(startDir);
        if (stats.isDirectory()) {
          files = (await walkVaultMarkdownFiles(rootReal, startDir)).files;
        }
      } catch {
        files = [];
      }

      files.sort((left, right) => right.modifiedAt - left.modifiedAt);

      const notes: ObsidianNoteSummary[] = [];
      for (const file of files) {
        if (tagFilter) {
          if (file.sizeBytes > MAX_NOTE_READ_BYTES) continue;
          try {
            const raw = await fs.readFile(file.absolute, "utf8");
            const parsed = parseObsidianMarkdown(raw);
            if (!parsed.tags.some((tag) => tag.toLowerCase() === tagFilter)) continue;
          } catch {
            continue;
          }
        }
        notes.push({
          path: file.relative,
          title: noteTitleFromRelative(file.relative),
          folder: noteFolderFromRelative(file.relative),
          modifiedAt: Math.round(file.modifiedAt),
          sizeBytes: file.sizeBytes,
          obsidianUri: buildObsidianUri(vault.name, file.relative)
        });
        if (notes.length >= limit) break;
      }

      return { vaultId: vault.id, vaultName: vault.name, folder, notes };
    },

    async searchNotes(input: ObsidianSearchInput, projectId?: string | null) {
      const query = input.query.trim();
      if (!query) {
        throw new Error("Search query must not be empty.");
      }
      const { vault, defaultFolder } = resolveVault(input.vaultId, projectId);
      const rootReal = await resolveSafeVaultRoot(vault);
      const { folder, startDir } = await resolveScopeFolder(rootReal, input.folder, defaultFolder);
      const limit = Math.max(1, Math.min(input.limit ?? DEFAULT_SEARCH_LIMIT, MAX_SEARCH_LIMIT));
      const needle = query.toLowerCase();
      const tagNeedle = needle.startsWith("#") ? needle.slice(1) : null;

      let files: Array<{ absolute: string; relative: string; modifiedAt: number; sizeBytes: number }> = [];
      try {
        const stats = await fs.stat(startDir);
        if (stats.isDirectory()) {
          files = (await walkVaultMarkdownFiles(rootReal, startDir)).files;
        }
      } catch {
        files = [];
      }

      files.sort((left, right) => right.modifiedAt - left.modifiedAt);

      const hits: ObsidianSearchHit[] = [];
      for (const file of files) {
        if (file.sizeBytes > MAX_NOTE_READ_BYTES) continue;
        const title = noteTitleFromRelative(file.relative);
        const titleIndex = title.toLowerCase().indexOf(needle);
        const pathIndex = file.relative.toLowerCase().indexOf(needle);

        let content: string;
        try {
          content = await fs.readFile(file.absolute, "utf8");
        } catch {
          continue;
        }

        const parsed = parseObsidianMarkdown(content);
        const matchedTag = parsed.tags.find((tag) => {
          const lower = tag.toLowerCase();
          return tagNeedle ? lower === tagNeedle || lower.startsWith(`${tagNeedle}/`) : lower.includes(needle);
        });

        if (titleIndex !== -1 || pathIndex !== -1) {
          hits.push({
            path: file.relative,
            title,
            folder: noteFolderFromRelative(file.relative),
            obsidianUri: buildObsidianUri(vault.name, file.relative),
            excerpt: parsed.body.trim().slice(0, 180).replace(/\s+/g, " "),
            matchedIn: "title"
          });
        } else if (matchedTag) {
          hits.push({
            path: file.relative,
            title,
            folder: noteFolderFromRelative(file.relative),
            obsidianUri: buildObsidianUri(vault.name, file.relative),
            excerpt: `Matched tag #${matchedTag}`,
            matchedIn: "tag"
          });
        } else if (parsed.frontmatterRaw && parsed.frontmatterRaw.toLowerCase().includes(needle)) {
          const fmIndex = parsed.frontmatterRaw.toLowerCase().indexOf(needle);
          hits.push({
            path: file.relative,
            title,
            folder: noteFolderFromRelative(file.relative),
            obsidianUri: buildObsidianUri(vault.name, file.relative),
            excerpt: buildExcerpt(parsed.frontmatterRaw, fmIndex, needle.length),
            matchedIn: "frontmatter"
          });
        } else {
          const bodyIndex = parsed.body.toLowerCase().indexOf(needle);
          if (bodyIndex !== -1) {
            hits.push({
              path: file.relative,
              title,
              folder: noteFolderFromRelative(file.relative),
              obsidianUri: buildObsidianUri(vault.name, file.relative),
              excerpt: buildExcerpt(parsed.body, bodyIndex, needle.length),
              matchedIn: "content"
            });
          }
        }

        if (hits.length >= limit) break;
      }

      return { vaultId: vault.id, vaultName: vault.name, folder, hits };
    },

    async readNote(input: ObsidianReadNoteInput, projectId?: string | null): Promise<ObsidianNoteDetail> {
      const { vault } = resolveVault(input.vaultId, projectId);
      const rootReal = await resolveSafeVaultRoot(vault);
      const relWithExt = ensureMarkdownExtension(input.path);
      const resolved = await resolveContainedPath(rootReal, relWithExt);
      const stats = await fs.stat(resolved.absolute);
      if (!stats.isFile()) {
        throw new Error(`Obsidian note "${resolved.normalized}" is not a file.`);
      }
      if (stats.size > MAX_NOTE_READ_BYTES) {
        throw new Error(`Obsidian note "${resolved.normalized}" exceeds the ${MAX_NOTE_READ_BYTES} byte read limit.`);
      }
      const content = await fs.readFile(resolved.absolute, "utf8");
      const parsed = parseObsidianMarkdown(content);
      return {
        path: resolved.normalized,
        title: noteTitleFromRelative(resolved.normalized),
        folder: noteFolderFromRelative(resolved.normalized),
        modifiedAt: Math.round(stats.mtimeMs),
        sizeBytes: stats.size,
        obsidianUri: buildObsidianUri(vault.name, resolved.normalized),
        content,
        frontmatterRaw: parsed.frontmatterRaw,
        frontmatter: parsed.frontmatter,
        wikilinks: parsed.wikilinks,
        tags: parsed.tags
      };
    },

    async writeNote(input: ObsidianWriteNoteInput, projectId?: string | null): Promise<ObsidianWriteResult> {
      if (input.content.length > MAX_NOTE_WRITE_CHARS) {
        throw new Error(`Note content exceeds the ${MAX_NOTE_WRITE_CHARS} character limit.`);
      }
      const { vault } = resolveVault(input.vaultId, projectId);
      const rootReal = await resolveSafeVaultRoot(vault);
      const relWithExt = ensureMarkdownExtension(input.path);
      const resolved = await resolveContainedPath(rootReal, relWithExt, { allowMissing: true });

      let existed = false;
      try {
        const stats = await fs.stat(resolved.absolute);
        existed = stats.isFile();
      } catch {
        existed = false;
      }

      if (existed && input.overwrite === false) {
        throw new Error(`Obsidian note "${resolved.normalized}" already exists and overwrite is false.`);
      }

      const finalContent = input.frontmatter
        ? mergeFrontmatterIntoMarkdown(input.content, input.frontmatter)
        : input.content;

      await fs.mkdir(path.dirname(resolved.absolute), { recursive: true });
      await fs.writeFile(resolved.absolute, finalContent, "utf8");

      return {
        vaultId: vault.id,
        vaultName: vault.name,
        path: resolved.normalized,
        created: !existed,
        obsidianUri: buildObsidianUri(vault.name, resolved.normalized)
      };
    },

    async appendNote(input: ObsidianAppendNoteInput, projectId?: string | null): Promise<ObsidianWriteResult> {
      if (input.content.length > MAX_NOTE_WRITE_CHARS) {
        throw new Error(`Appended content exceeds the ${MAX_NOTE_WRITE_CHARS} character limit.`);
      }
      const { vault } = resolveVault(input.vaultId, projectId);
      const rootReal = await resolveSafeVaultRoot(vault);
      const relWithExt = ensureMarkdownExtension(input.path);
      const resolved = await resolveContainedPath(rootReal, relWithExt, { allowMissing: true });

      let existing = "";
      let existed = false;
      try {
        existing = await fs.readFile(resolved.absolute, "utf8");
        existed = true;
      } catch (error) {
        if ((error as NodeJS.ErrnoException)?.code !== "ENOENT") throw error;
        if (input.createIfMissing === false) {
          throw new Error(`Obsidian note "${resolved.normalized}" does not exist.`);
        }
      }

      const updated = appendToMarkdownSection(existing, input.content, input.heading);
      await fs.mkdir(path.dirname(resolved.absolute), { recursive: true });
      await fs.writeFile(resolved.absolute, updated, "utf8");

      return {
        vaultId: vault.id,
        vaultName: vault.name,
        path: resolved.normalized,
        created: !existed,
        obsidianUri: buildObsidianUri(vault.name, resolved.normalized)
      };
    },

    async readPinnedNotesDigest(projectId: string | null | undefined, maxChars: number = DEFAULT_PINNED_DIGEST_CHARS): Promise<string | null> {
      const target = resolveObsidianWorkspaceTarget(options.getSettings(), projectId);
      if (!target || target.pinnedNotes.length === 0) return null;

      let rootReal: string;
      try {
        rootReal = await resolveSafeVaultRoot({ id: target.vaultId, name: target.vaultName, path: target.vaultPath });
      } catch {
        return null;
      }

      const sections: string[] = [];
      let remaining = maxChars;

      for (const notePath of target.pinnedNotes) {
        if (remaining <= 80) break;
        try {
          const resolved = await resolveContainedPath(rootReal, ensureMarkdownExtension(notePath));
          const stats = await fs.stat(resolved.absolute);
          if (!stats.isFile() || stats.size > MAX_NOTE_READ_BYTES) continue;
          const raw = (await fs.readFile(resolved.absolute, "utf8")).trim();
          if (!raw) continue;
          const header = `### ${resolved.normalized}\n`;
          const budget = remaining - header.length;
          if (budget <= 40) break;
          const snippet = raw.length > budget ? `${raw.slice(0, budget - 16).trimEnd()}\n… (truncated)` : raw;
          sections.push(`${header}${snippet}`);
          remaining -= header.length + snippet.length + 2;
        } catch {
          continue;
        }
      }

      if (sections.length === 0) return null;
      return `Pinned Obsidian notes (vault "${target.vaultName}"):\n\n${sections.join("\n\n")}`;
    }
  };
}
