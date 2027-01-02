export interface SelfUpdateOptions {
  readonly version: string;
  /** Where releases are published, without a trailing slash. */
  readonly releases: string;
  /** The published checksum line of the latest package. */
  readonly readLatest: () => Promise<string>;
  /** Downloads and installs the latest release. Resolves only if this version is still the one running afterwards. */
  readonly install: () => Promise<void>;
  readonly now: () => number;
}
