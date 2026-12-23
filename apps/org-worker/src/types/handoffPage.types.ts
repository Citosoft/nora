import type { InvitePreview } from "@shared/types/org-server/organizations.types";

/** A page a shared link opens in a browser, which hands the visitor on to Nora. */
export interface HandoffPage {
  readonly title: string;
  /** Trusted markup: anything from outside must already be escaped. */
  readonly body: string;
  readonly serverName: string;
  readonly found: boolean;
}

export interface HandoffTargets {
  readonly serverName: string;
  /** The `nora://` link the "Open in Nora" button follows. */
  readonly appLink: string;
  readonly downloadUrl: string;
}

export interface JoinPageInput extends HandoffTargets {
  readonly preview: InvitePreview;
  /** Where to accept in the browser, or null while the web admin is turned off. */
  readonly browserPath: string | null;
}

export interface ApprovePageInput extends HandoffTargets {
  readonly valid: boolean;
  readonly browserPath: string | null;
}

export interface ThreadPageInput extends HandoffTargets {
  readonly valid: boolean;
}
