import type { OrgHubCore } from "../../src/core/orgHubCore";
import type { Actor, OrgResult } from "../../src/types/core.types";
import type { OrgOperation } from "../../src/types/operations.types";

export interface CoreHarness {
  readonly core: OrgHubCore;
  /** Runs an operation and returns its value, failing the test when it fails. */
  ok(actor: Actor, operation: OrgOperation): unknown;
  /** Runs an operation and returns the result, for asserting failures. */
  call(actor: Actor, operation: OrgOperation): OrgResult<unknown>;
  advance(milliseconds: number): void;
  now(): Date;
}
