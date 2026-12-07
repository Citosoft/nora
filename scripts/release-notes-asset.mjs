import { readdir, readFile } from "node:fs/promises";
import path from "node:path";

const VERSIONED_CHANGELOG_PATTERN = /^v(\d+)\.(\d+)\.(\d+)\.md$/i;

function parseChangelogFileName(fileName) {
  const match = fileName.match(VERSIONED_CHANGELOG_PATTERN);
  if (!match) {
    return null;
  }

  return {
    fileName,
    version: `${match[1]}.${match[2]}.${match[3]}`,
    major: Number(match[1]),
    minor: Number(match[2]),
    patch: Number(match[3])
  };
}

function compareDesc(left, right) {
  if (left.major !== right.major) return right.major - left.major;
  if (left.minor !== right.minor) return right.minor - left.minor;
  return right.patch - left.patch;
}

/**
 * Resolves the changelog for the current package version (`changelogs/vX.Y.Z.md`),
 * falling back to the highest semver versioned changelog file if the exact version file is missing or empty.
 */
export async function resolveLatestChangelog(rootDir = process.cwd()) {
  const packageJsonPath = path.join(rootDir, "package.json");
  const packageJson = JSON.parse(await readFile(packageJsonPath, "utf8"));
  const appVersion = typeof packageJson.version === "string" && packageJson.version.trim()
    ? packageJson.version.trim()
    : "0.0.0";

  const changelogsDir = path.join(rootDir, "changelogs");
  const exactPath = path.join(changelogsDir, `v${appVersion}.md`);
  try {
    const exactContent = (await readFile(exactPath, "utf8")).trim();
    if (exactContent) {
      return { version: appVersion, markdown: exactContent };
    }
  } catch {
    // Fall through to scan for the latest versioned changelog.
  }

  let entries = [];
  try {
    entries = await readdir(changelogsDir);
  } catch {
    return { version: appVersion, markdown: "" };
  }

  const versionedFiles = entries
    .map(parseChangelogFileName)
    .filter((entry) => entry !== null)
    .sort(compareDesc);

  for (const entry of versionedFiles) {
    try {
      const content = (await readFile(path.join(changelogsDir, entry.fileName), "utf8")).trim();
      if (content) {
        return { version: entry.version, markdown: content };
      }
    } catch {
      // Skip unreadable file and try the next candidate.
    }
  }

  return { version: appVersion, markdown: "" };
}
