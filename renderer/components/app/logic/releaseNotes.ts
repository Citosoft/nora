import type {
  ParsedReleaseNotes,
  PostUpdateReleaseNotesVisibilityInput,
  ReleaseNotesPayload,
  ReleaseNotesSection,
  ReleaseNotesSectionKind
} from "@/components/app/types/releaseNotes.types";
import { APP_VERSION } from "@shared/appMeta";
import { isNewerVersion } from "@shared/semanticVersion";

const SECTION_HEADING_PATTERN = /^#{2,3}\s+(.+?)\s*$/;
const BULLET_ITEM_PATTERN = /^[-*]\s+(.*)$/;

function classifySectionKind(title: string): ReleaseNotesSectionKind {
  const normalized = title.trim().toLowerCase();
  if (normalized === "features" || normalized === "new features" || normalized === "added") {
    return "features";
  }
  if (normalized === "improvements" || normalized === "changed" || normalized === "enhancements") {
    return "improvements";
  }
  if (normalized === "fixes" || normalized === "bug fixes" || normalized === "fixed") {
    return "fixes";
  }
  return "other";
}

/** Parses changelog markdown (`### Features`, `### Improvements`, `### Fixes`) into non-empty sections. */
export function parseReleaseNotesMarkdown(markdown: string): ParsedReleaseNotes {
  const trimmed = markdown.trim();
  if (!trimmed) {
    return { sections: [], fallbackMarkdown: "" };
  }

  const sections: ReleaseNotesSection[] = [];
  let currentSection: ReleaseNotesSection | null = null;

  for (const rawLine of trimmed.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) {
      continue;
    }

    const headingMatch = line.match(SECTION_HEADING_PATTERN);
    if (headingMatch) {
      const title = headingMatch[1].trim();
      currentSection = {
        kind: classifySectionKind(title),
        title,
        items: []
      };
      sections.push(currentSection);
      continue;
    }

    if (!currentSection) {
      continue;
    }

    const bulletMatch = line.match(BULLET_ITEM_PATTERN);
    if (bulletMatch) {
      const item = bulletMatch[1].trim();
      if (item) {
        currentSection.items.push(item);
      }
      continue;
    }

    if (currentSection.items.length > 0) {
      const lastIndex = currentSection.items.length - 1;
      currentSection.items[lastIndex] = `${currentSection.items[lastIndex]} ${line}`;
    } else {
      currentSection.items.push(line);
    }
  }

  const nonEmptySections = sections.filter((section) => section.items.length > 0);
  if (nonEmptySections.length === 0) {
    return { sections: [], fallbackMarkdown: trimmed };
  }

  return { sections: nonEmptySections, fallbackMarkdown: "" };
}

export function parseReleaseNotesPayload(raw: unknown, fallbackVersion: string): ReleaseNotesPayload {
  if (typeof raw !== "object" || raw === null) {
    return { version: fallbackVersion, markdown: "" };
  }

  const record = raw as Record<string, unknown>;
  const version = typeof record.version === "string" && record.version.trim()
    ? record.version.trim()
    : fallbackVersion;
  const markdown = typeof record.markdown === "string" ? record.markdown.trim() : "";
  return { version, markdown };
}

export function getBundledReleaseNotes(): ReleaseNotesPayload {
  return parseReleaseNotesPayload(
    typeof __BUNDLED_RELEASE_NOTES__ !== "undefined" ? __BUNDLED_RELEASE_NOTES__ : null,
    APP_VERSION
  );
}

export function hasReleaseNotesContent(notes: ReleaseNotesPayload | null): boolean {
  if (!notes) {
    return false;
  }
  const parsed = parseReleaseNotesMarkdown(notes.markdown);
  return parsed.sections.length > 0 || parsed.fallbackMarkdown.length > 0;
}

/** Fresh installs record the current version quietly instead of popping up a post-update dialog. */
export function shouldSeedLastSeenAppVersion(
  input: Pick<PostUpdateReleaseNotesVisibilityInput, "lastSeenVersion" | "isExistingInstall">
): boolean {
  return input.lastSeenVersion === null && !input.isExistingInstall;
}

/** Shows the post-update changelog once when opening a newer version than previously seen. */
export function shouldShowPostUpdateReleaseNotes(input: PostUpdateReleaseNotesVisibilityInput): boolean {
  if (input.dismissed || input.blocked) {
    return false;
  }
  if (input.lastSeenVersion === null) {
    return input.isExistingInstall;
  }
  return isNewerVersion(input.lastSeenVersion, input.currentVersion);
}
