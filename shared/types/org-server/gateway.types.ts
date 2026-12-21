import type { z } from "zod";
import type {
  organizationEventSchema,
  organizationReplySchema,
  organizationRequestSchema,
  organizationViewSchema,
  orgRefSchema,
  orgServerViewSchema
} from "@shared/org-server/gateway";
import type { OrgActionKind, OrgActionResult } from "./actions.types";
import type { OrgServerErrorCode } from "./activity.types";

export type OrgServerView = z.infer<typeof orgServerViewSchema>;
export type OrgRef = z.infer<typeof orgRefSchema>;
export type OrganizationView = z.infer<typeof organizationViewSchema>;
export type OrganizationEvent = z.infer<typeof organizationEventSchema>;
export type OrganizationRequest = z.input<typeof organizationRequestSchema>;
export type OrganizationReply = z.infer<typeof organizationReplySchema>;

/** Requests answered with the whole view. */
export type OrganizationViewRequest = Exclude<
  OrganizationRequest,
  { kind: "run" | "list-thread-links" | "save-thread-link" | "delete-thread-link" }
>;

/** What a `run` resolves to. Failures stay typed because errors lose custom fields crossing the context bridge. */
export type OrgRunOutcome<K extends OrgActionKind> =
  | { ok: true; value: OrgActionResult<K> }
  /** `code` is null when the server could not be reached or answered with something other than an org error. */
  | { ok: false; code: OrgServerErrorCode | null; message: string };
