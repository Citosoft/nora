export const PUBLIC_RELEASE_REPOSITORY = "Citosoft/nora";

export function getPublicReleaseUrl(tagName: string): string {
  return `https://github.com/${PUBLIC_RELEASE_REPOSITORY}/releases/tag/${tagName}`;
}

export function getLatestPublicReleaseUrl(): string {
  return `https://github.com/${PUBLIC_RELEASE_REPOSITORY}/releases/latest`;
}

/** Releases of the headless server, in the layout `scripts/server/setup.sh` reads. */
export const PUBLIC_SERVER_RELEASES_URL = `https://github.com/${PUBLIC_RELEASE_REPOSITORY}/releases`;

export function getLatestPublicReleaseApiUrl(): string {
  return `https://api.github.com/repos/${PUBLIC_RELEASE_REPOSITORY}/releases/latest`;
}
