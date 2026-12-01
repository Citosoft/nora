import type { ParsedGitRepositoryInput } from "./types/githubClone.types";

const SAFE_SEGMENT_PATTERN = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,99}$/;
const GITHUB_SHORTHAND_PATTERN = /^([a-zA-Z0-9](?:[a-zA-Z0-9-]{0,38}))\/([a-zA-Z0-9._-]{1,100})$/;
const SCP_STYLE_SSH_PATTERN = /^([^@\s/]+)@([^:\s/]+):(.+)$/;
const GITHUB_WEB_SUBPATH_SEGMENTS = new Set([
  "tree",
  "blob",
  "commit",
  "commits",
  "issues",
  "pull",
  "pulls",
  "releases",
  "actions",
  "wiki",
  "settings",
  "branches",
  "tags",
  "compare"
]);

function isGitHubHost(host: string): boolean {
  const normalized = host.toLowerCase();
  return normalized === "github.com" || normalized.endsWith(".github.com");
}

function stripGitSuffix(name: string): string {
  return name.replace(/\.git$/i, "");
}

function isSafeRepoSegment(segment: string): boolean {
  if (!segment || segment === "." || segment === "..") {
    return false;
  }
  return SAFE_SEGMENT_PATTERN.test(segment);
}

/**
 * Validates and normalizes a single-segment target folder name for cloning.
 * Returns `null` when the input is empty or contains path separators / unsafe segments.
 */
export function normalizeCloneDirectoryName(rawName: string): string | null {
  const trimmed = rawName.trim();
  if (!trimmed || trimmed === "." || trimmed === "..") {
    return null;
  }
  if (trimmed.includes("/") || trimmed.includes("\\") || trimmed.includes("\0")) {
    return null;
  }
  if (!SAFE_SEGMENT_PATTERN.test(trimmed)) {
    return null;
  }
  return trimmed;
}

/**
 * Parses a GitHub shorthand (`owner/repo`), HTTPS URL, or SSH remote URL into a
 * normalized clone descriptor. Rejects local paths, `file://`, `ext::`, and
 * leading-dash inputs so values can be passed safely to `git clone`.
 */
export function parseGitRepositoryInput(rawInput: string): ParsedGitRepositoryInput | null {
  const trimmed = rawInput.trim();
  if (!trimmed || trimmed.startsWith("-") || /\s/.test(trimmed)) {
    return null;
  }

  // Reject dangerous or non-remote git transports explicitly.
  if (/^(file|ext):/i.test(trimmed) || trimmed.includes("::")) {
    return null;
  }

  // `owner/repo` shorthand -> GitHub HTTPS clone URL.
  const shorthandMatch = trimmed.match(GITHUB_SHORTHAND_PATTERN);
  if (shorthandMatch) {
    const owner = shorthandMatch[1];
    const repoName = stripGitSuffix(shorthandMatch[2]);
    if (!isSafeRepoSegment(owner) || !isSafeRepoSegment(repoName)) {
      return null;
    }
    return {
      cloneUrl: `https://github.com/${owner}/${repoName}.git`,
      protocol: "https",
      host: "github.com",
      owner,
      repoName,
      displayName: `${owner}/${repoName}`,
      isGitHub: true
    };
  }

  // `github.com/owner/repo` without scheme -> normalize to HTTPS.
  if (/^github\.com\/.+/i.test(trimmed)) {
    return parseGitRepositoryInput(`https://${trimmed}`);
  }

  // SCP-style SSH: `git@github.com:owner/repo.git`
  const scpMatch = trimmed.match(SCP_STYLE_SSH_PATTERN);
  if (scpMatch) {
    const user = scpMatch[1];
    const host = scpMatch[2].toLowerCase();
    const rawRepoPath = scpMatch[3].replace(/^\/+/, "").replace(/\/+$/, "");
    const segments = rawRepoPath.split("/").filter(Boolean);
    if (segments.length < 2) {
      return null;
    }
    const lastSegment = stripGitSuffix(segments[segments.length - 1]);
    const ownerSegments = segments.slice(0, -1);
    if (!isSafeRepoSegment(lastSegment) || ownerSegments.some((segment) => !isSafeRepoSegment(segment))) {
      return null;
    }
    const owner = ownerSegments.join("/");
    const repoPath = `${owner}/${lastSegment}.git`;
    return {
      cloneUrl: `${user}@${host}:${repoPath}`,
      protocol: "ssh",
      host,
      owner,
      repoName: lastSegment,
      displayName: `${owner}/${lastSegment}`,
      isGitHub: isGitHubHost(host)
    };
  }

  // Standard URLs: `https://...`, `http://...`, `ssh://...`
  let parsedUrl: URL;
  try {
    parsedUrl = new URL(trimmed);
  } catch {
    return null;
  }

  const scheme = parsedUrl.protocol.toLowerCase();
  if (scheme !== "https:" && scheme !== "http:" && scheme !== "ssh:") {
    return null;
  }

  const host = parsedUrl.hostname.toLowerCase();
  if (!host) {
    return null;
  }

  const rawSegments = parsedUrl.pathname.split("/").filter(Boolean);
  if (rawSegments.length < 2) {
    return null;
  }

  const githubHost = isGitHubHost(host);
  let effectiveSegments = rawSegments;
  // Strip GitHub web UI subpaths such as `/owner/repo/tree/main` or `/owner/repo/pull/12`.
  if (githubHost && rawSegments.length > 2 && GITHUB_WEB_SUBPATH_SEGMENTS.has(rawSegments[2].toLowerCase())) {
    effectiveSegments = rawSegments.slice(0, 2);
  }

  const repoName = stripGitSuffix(effectiveSegments[effectiveSegments.length - 1]);
  const ownerSegments = effectiveSegments.slice(0, -1);
  if (!isSafeRepoSegment(repoName) || ownerSegments.some((segment) => !isSafeRepoSegment(segment))) {
    return null;
  }

  const owner = ownerSegments.join("/");
  const protocol: "https" | "ssh" = scheme === "ssh:" ? "ssh" : "https";
  const hostWithPort = parsedUrl.host.toLowerCase();
  const normalizedPath = `/${owner}/${repoName}.git`;
  const cloneUrl =
    scheme === "ssh:"
      ? `ssh://${parsedUrl.username ? `${parsedUrl.username}@` : ""}${hostWithPort}${normalizedPath}`
      : `${scheme}//${hostWithPort}${normalizedPath}`;

  return {
    cloneUrl,
    protocol,
    host,
    owner,
    repoName,
    displayName: `${owner}/${repoName}`,
    isGitHub: githubHost
  };
}
