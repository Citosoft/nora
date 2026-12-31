import type { ConnectorSignInStopReason } from "@main/types/connectors/connectors.types";

const MESSAGES: Record<ConnectorSignInStopReason, string> = {
  "timed-out": "The sign-in timed out.",
  replaced: "A newer sign-in replaced this one.",
  cancelled: "The sign-in was cancelled."
};

/** The reason a connector sign-in is aborted with, so the callback and the connector state can say why it ended. */
export class ConnectorSignInStopped extends Error {
  constructor(readonly reason: ConnectorSignInStopReason, message = MESSAGES[reason]) {
    super(message);
    this.name = "ConnectorSignInStopped";
  }
}

export const signInStopReason = (value: unknown): ConnectorSignInStopReason => value instanceof ConnectorSignInStopped ? value.reason : "cancelled";
