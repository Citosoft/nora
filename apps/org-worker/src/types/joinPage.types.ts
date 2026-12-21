import type { InvitePreview } from "./core.types";

export interface JoinPageInput {
  readonly serverName: string;
  readonly preview: InvitePreview;
  /** The `nora://join` link the "Open in Nora" button follows. */
  readonly appLink: string;
  readonly downloadUrl: string;
}
