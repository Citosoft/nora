import type { z } from "zod";
import type { ORG_ACTION_RESULT_SCHEMAS, orgActionSchema } from "@shared/org-server/actions";

/** An org action after validation (defaults applied). */
export type OrgAction = z.output<typeof orgActionSchema>;
/** An org action as a caller writes it (fields with defaults may be left out). */
export type OrgActionInput = z.input<typeof orgActionSchema>;
export type OrgActionKind = OrgAction["kind"];
export type OrgActionInputOf<K extends OrgActionKind> = Extract<OrgActionInput, { kind: K }>;
export type OrgActionResult<K extends OrgActionKind> = z.output<(typeof ORG_ACTION_RESULT_SCHEMAS)[K]>;

/** JSON bodies an action sends; every body is one of the request contracts. */
export type OrgActionBody = Extract<OrgAction, { input: object }>["input"] | { code: string };

export interface OrgHttpRequest {
  method: "GET" | "POST" | "PATCH" | "DELETE";
  /** Path (and query) relative to the server origin. */
  path: string;
  body: OrgActionBody | null;
}
