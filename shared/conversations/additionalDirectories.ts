import { z } from "zod";

/** Maximum number of additional directory roots a single thread can attach alongside its primary workspace. */
export const MAX_ADDITIONAL_DIRECTORIES = 20;

export const additionalDirectoriesSchema = z.array(z.string().trim().min(1).max(32_768)).max(MAX_ADDITIONAL_DIRECTORIES);

/** True for POSIX (`/foo`), Windows drive (`C:\foo` or `C:/foo`), and UNC (`\\server\share`) absolute paths. */
export function isAbsoluteDirectoryPath(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) return false;
  return trimmed.startsWith("/") || /^[A-Za-z]:[\\/]/.test(trimmed) || trimmed.startsWith("\\\\");
}

function stripTrailingSeparators(value: string): string {
  const trimmed = value.trim();
  if (trimmed === "/" || /^[A-Za-z]:[\\/]$/.test(trimmed)) return trimmed;
  return trimmed.replace(/[\\/]+$/, "");
}

/**
 * Normalizes and deduplicates absolute directory paths, preserving order and excluding `primaryRoot` when given.
 * Non-absolute or blank entries are dropped.
 */
export function normalizeAdditionalDirectories(directories: readonly string[] | undefined, primaryRoot?: string): string[] {
  if (!directories?.length) return [];
  const primary = primaryRoot ? stripTrailingSeparators(primaryRoot) : null;
  const seen = new Set<string>(primary ? [primary] : []);
  const result: string[] = [];
  for (const raw of directories) {
    const trimmed = raw.trim();
    if (!isAbsoluteDirectoryPath(trimmed)) continue;
    const normalized = stripTrailingSeparators(trimmed);
    if (!normalized || seen.has(normalized)) continue;
    seen.add(normalized);
    result.push(normalized);
    if (result.length >= MAX_ADDITIONAL_DIRECTORIES) break;
  }
  return result;
}

/** Browser-safe folder basename for displaying attached directory chips. */
export function directoryBasename(directoryPath: string): string {
  const cleaned = stripTrailingSeparators(directoryPath);
  const parts = cleaned.split(/[\\/]/).filter(Boolean);
  return parts.at(-1) ?? cleaned;
}
