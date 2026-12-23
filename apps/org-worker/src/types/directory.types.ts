import type { OrgRole } from "@shared/types/org-server/roles.types";
import type { Clock } from "./core.types";

/** What Nora Cloud keeps about an organisation as its operator. Owners are the only people named. */
export interface DirectoryEntry {
  readonly orgId: string;
  readonly name: string;
  readonly createdAt: string;
  readonly owners: ReadonlyArray<{ readonly name: string | null; readonly email: string | null }>;
  readonly roleCounts: Readonly<Record<OrgRole, number>>;
  readonly libraryItems: number;
  readonly turns30d: number;
  readonly aiUsers30d: number;
  readonly tokens30d: number;
}

export interface OrgDirectory {
  save(entry: DirectoryEntry, activeAt: Date): Promise<void>;
  /** Adds an organisation with no recorded use, unless it is already listed. True when it was added. */
  addMissing(entry: DirectoryEntry): Promise<boolean>;
  remove(orgId: string): Promise<void>;
}

/** `deleted` means the storage no longer holds an organisation. */
export type CatchUpResult = "added" | "listed" | "deleted" | "failed";

/** The part of an org a report is built from. */
export interface DirectorySource {
  /** Null once the organisation is deleted. */
  directoryEntry(): DirectoryEntry | null;
  directoryReportedAt(): number;
  setDirectoryReportedAt(at: number): void;
}

export interface DirectoryReporterDeps {
  readonly source: DirectorySource;
  readonly directory: OrgDirectory;
  readonly clock: Clock;
  readonly onError: (error: unknown) => void;
}

export interface DirectoryReporter {
  /** A member used the organisation. `changed` reports straight away instead of at most hourly. */
  used(changed: boolean): Promise<void>;
  deleted(orgId: string): Promise<void>;
  /** Lists an organisation that existed before the directory did, without counting it as used. */
  catchUp(): Promise<CatchUpResult>;
}
