import type { ActivityEvent, PresentedActivityEvent } from "@shared/types/org-server/activity.types";
import type { OrgMember } from "@shared/types/org-server/organizations.types";
import type { LoadState } from "./loadState.types";

export interface ActivityFeed {
  readonly state: LoadState<readonly ActivityEvent[]>;
  readonly reload: () => void;
  /** Null when everything has been loaded. */
  readonly loadOlder: (() => void) | null;
  readonly loadingOlder: boolean;
  readonly olderError: string | null;
}

/** Older pages added to the first page they continue from; ignored once that page is replaced. */
export interface OlderActivity<Page> {
  readonly after: Page;
  readonly events: readonly ActivityEvent[];
  readonly nextBefore: number | null;
}

export interface ActivityTableProps {
  readonly events: readonly ActivityEvent[];
  readonly members: readonly OrgMember[];
}

export interface ActivityDay {
  readonly key: string;
  readonly events: readonly PresentedActivityEvent[];
}

export interface ActivityExport {
  readonly events: readonly ActivityEvent[];
  /** Older matching events were left out. */
  readonly truncated: boolean;
}
