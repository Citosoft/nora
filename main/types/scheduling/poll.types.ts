export interface PollState {
  seen: Record<string, string>;
  lastPolledAt: string;
}

export type ConnectorPollResult =
  | { kind: "baseline"; nextState: PollState; itemCount: number }
  | { kind: "unchanged"; nextState: PollState }
  | { kind: "changed"; nextState: PollState; count: number; items: import("@main/jsonValue").JsonValue[]; summary: string; context: string };

/** Where an owner keeps poll fingerprints; `ownerKey` is opaque to the core. */
export interface PollStateStore {
  getPollState(ownerKey: string): PollState | null;
  putPollState(ownerKey: string, state: PollState): void;
}

/** The connector-poll fields a trigger must carry, whichever owner defines it. */
export interface ConnectorPollSpec {
  readonly connectorId: string;
  readonly tool: string;
  readonly args: Record<string, unknown>;
  /** JSONata expression returning the items to watch. */
  readonly select?: string | undefined;
  /** Property holding each item's stable id. */
  readonly idField?: string | undefined;
}
